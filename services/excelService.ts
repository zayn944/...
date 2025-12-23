import * as XLSX from 'xlsx';
import { RawRow, ComparisonResult } from '../types';

export const readExcelFile = (file: File, useLetterHeaders = false): Promise<RawRow[]> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        
        const options: XLSX.Sheet2JSONOpts = { 
          raw: false, 
          defval: "" 
        };
        
        // If true, keys will be "A", "B", "C"... instead of header names
        if (useLetterHeaders) {
          options.header = "A";
        }

        const jsonData = XLSX.utils.sheet_to_json<RawRow>(worksheet, options);
        resolve(jsonData);
      } catch (error) {
        reject(error);
      }
    };
    reader.onerror = (error) => reject(error);
    reader.readAsArrayBuffer(file);
  });
};

// Helper to normalize strings for key comparison (removes spaces, case insensitive)
const normalizeKey = (val: any): string => {
  if (val === null || val === undefined) return "";
  return String(val).trim().toLowerCase().replace(/[^a-z0-9]/g, '');
};

// Helper to find a column header that matches a list of possible keywords (for Date/Amount)
const findColumnHeader = (headers: string[], keywords: string[]): string | undefined => {
  const normalize = (str: string) => str.toLowerCase().replace(/[^a-z0-9]/g, '');
  
  for (const keyword of keywords) {
    const nKeyword = normalize(keyword);
    const exact = headers.find(h => normalize(h) === nKeyword);
    if (exact) return exact;
    const partial = headers.find(h => normalize(h).includes(nKeyword));
    if (partial) return partial;
  }
  return undefined;
};

export const compareDatasets = async (file1: File, file2: File): Promise<ComparisonResult> => {
  const [data1, data2Raw] = await Promise.all([
    readExcelFile(file1, false), // Sheet 1 (Opayo): Standard headers
    readExcelFile(file2, true)   // Sheet 2 (Reconciliation): Letter headers (A, B, C...) for strict column targeting
  ]);

  // Handle empty files
  if (data1.length === 0 || data2Raw.length === 0) {
    return { headers: [], rows: [], unmatchedRows: [], matchCount: 0 };
  }

  const headers1 = Object.keys(data1[0]);

  // --- CONFIGURATION SHEET 1 (Opayo) ---
  
  // 1. Sheet 1: VPS Authcode & Amount
  const authCol1 = headers1.find(h => normalizeKey(h).includes('vpsauthcode')) 
                || headers1.find(h => normalizeKey(h).includes('vps'))
                || headers1.find(h => normalizeKey(h).includes('auth'));
  
  const amountKeywords = ['amount', 'transamount', 'transactionamount', 'value', 'total', 'net'];
  const amountCol1 = findColumnHeader(headers1, amountKeywords);

  console.log('Opayo Sheet Configuration:', { auth: authCol1, amount: amountCol1 });

  if (!authCol1) {
    console.warn("Could not find Authcode column in Opayo sheet.");
    return { headers: [], rows: [], unmatchedRows: [], matchCount: 0 };
  }

  // --- CONFIGURATION SHEET 2 (Credit Card Reconciliation) ---
  
  // We need to find which Letter (A, B, C...) corresponds to "Authorisation"
  // And also find the Amount column in this sheet for unmatched rows
  let authCol2Letter = "";
  let amountCol2Letter = "";
  let headerRowIndex = -1;

  for (let i = 0; i < Math.min(data2Raw.length, 20); i++) {
    const row = data2Raw[i];
    let foundAuth = false;
    
    // Check values in this row to see if one matches "Authorisation"
    for (const [colLetter, cellValue] of Object.entries(row)) {
      const val = normalizeKey(cellValue);
      if (!authCol2Letter && (val.includes('authorisation') || val === 'auth' || val === 'authorization')) {
        authCol2Letter = colLetter;
        foundAuth = true;
      }
    }

    // If we found the Authorisation column, assume this is the header row and look for Amount
    if (foundAuth) {
      headerRowIndex = i;
      
      // Scan for Amount in this same row
      for (const [colLetter, cellValue] of Object.entries(row)) {
        const val = normalizeKey(cellValue);
        if (amountKeywords.some(keyword => val.includes(keyword))) {
          amountCol2Letter = colLetter;
          break; // Use first match
        }
      }
      break;
    }
  }

  const dateColLetter = "D"; // Strict requirement: Column D

  console.log('Reconciliation Sheet Configuration:', { 
    authColumnLetter: authCol2Letter, 
    amountColumnLetter: amountCol2Letter,
    headerRowIndex,
    targetDateColumn: dateColLetter 
  });

  if (!authCol2Letter) {
    console.warn("Could not find 'Authorisation' column in Reconciliation sheet.");
    return { headers: [], rows: [], unmatchedRows: [], matchCount: 0 };
  }

  // --- PROCESSING ---

  // 1. Build lookup Map from File 1: Authcode -> Amount
  const referenceData = new Map<string, string>();
  
  data1.forEach(row => {
    const authVal = row[authCol1];
    const normAuth = normalizeKey(authVal);
    
    if (normAuth) {
      // Store the amount from File 1 associated with this auth code
      const amountVal = amountCol1 ? (row[amountCol1] || "N/A") : "N/A";
      referenceData.set(normAuth, amountVal);
    }
  });

  // Track which auth codes from Sheet 1 were actually matched
  const matchedAuthCodes = new Set<string>();

  const matchedRows: RawRow[] = [];
  const unmatchedRows: RawRow[] = []; // Stores unmatched from both sheets
  
  // Updated Headers to use specific names
  const targetHeaders = ["Link Code (Auth)", "Amount (Opayo)", `Card Date (Column D)`];

  // 2. Scan File 2 (Reconciliation) to find matches AND unmatched items from Reconciliation
  // Start AFTER the header row
  for (let i = headerRowIndex + 1; i < data2Raw.length; i++) {
    const row = data2Raw[i];
    const authVal2 = row[authCol2Letter]; // The Authorisation code in Reconciliation
    
    if (!authVal2) continue;

    const normAuth = normalizeKey(authVal2);

    // Link: If the auth code from Reconciliation exists in Opayo...
    if (referenceData.has(normAuth)) {
      matchedAuthCodes.add(normAuth); // Mark as matched

      // Amount from Opayo (Sheet 1)
      const amountFromSheet1 = referenceData.get(normAuth);
      
      // Date from Reconciliation (Sheet 2), STRICTLY Column D
      const dateFromSheet2 = row[dateColLetter] || "N/A";

      const newRow: RawRow = {
        "Link Code (Auth)": authVal2, 
        "Amount (Opayo)": amountFromSheet1,
        [`Card Date (Column D)`]: dateFromSheet2
      };
      matchedRows.push(newRow);
    } else {
      // It exists in Reconciliation but NOT in Opayo
      // Capture Unmatched from Reconciliation
      unmatchedRows.push({
        "Unmatched Authcode": authVal2,
        "Source Sheet": "Credit Card Reconciliation",
        "Amount": amountCol2Letter ? (row[amountCol2Letter] || "N/A") : "N/A", // Extracted from Sheet 2
        "Card Date": row[dateColLetter] || "N/A" // Capture the date specifically
      });
    }
  }

  // 3. Find Unmatched Items from Opayo (Items in Sheet 1 that were not found in Reconciliation)
  data1.forEach(row => {
    const authVal = row[authCol1];
    const normAuth = normalizeKey(authVal);
    
    // If valid auth code exists but was not marked as matched
    if (normAuth && !matchedAuthCodes.has(normAuth)) {
      unmatchedRows.push({
        "Unmatched Authcode": authVal,
        "Source Sheet": "Opayo",
        "Amount": amountCol1 ? (row[amountCol1] || "N/A") : "N/A", // Capture the amount specifically
        "Card Date": "" // Empty for Opayo
      });
    }
  });

  return {
    headers: targetHeaders,
    rows: matchedRows,
    unmatchedRows: unmatchedRows,
    matchCount: matchedRows.length
  };
};