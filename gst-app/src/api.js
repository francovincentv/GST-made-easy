const API_BASE = '/api';

export const UNAUTHORIZED_EVENT = 'zira:unauthorized';

// Tells the app when a session has expired, so it can return to the sign-in screen.
async function apiFetch(url, options) {
  const response = await fetch(url, options);
  if (response.status === 401 && !url.startsWith(`${API_BASE}/auth/`)) {
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
  return response;
}

const GST_STATE_CODES = {
  '01': 'Jammu and Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra and Nagar Haveli and Daman and Diu',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
};

export function getStateFromGstin(gstin) {
  if (!gstin || gstin.length < 2) return '';
  return GST_STATE_CODES[gstin.slice(0, 2)] || '';
}

function normalizeBusiness(item) {
  const gstin = item.gstin ?? item.GSTIN ?? '';
  return {
    id: item.id ?? item.Id,
    businessName: item.businessName ?? item.BusinessName ?? '',
    gstin,
    pan: item.pan ?? item.PAN ?? '',
    state: item.state ?? item.State ?? getStateFromGstin(gstin),
    email: item.email ?? item.Email ?? '',
    phone: item.phone ?? item.Phone ?? '',
    createdAt: item.createdAt ?? item.CreatedAt ?? null,
    hasOwner: item.hasOwner ?? false,
    role: item.role ?? null,
  };
}

async function parseErrorMessage(response, fallback) {
  const text = await response.text();
  if (!text) return fallback;
  try {
    const parsed = JSON.parse(text);
    if (typeof parsed === 'string') return parsed;
    return parsed.detail || parsed.title || parsed.message || fallback;
  } catch {
    return text;
  }
}

export async function fetchCurrentUser() {
  const response = await apiFetch(`${API_BASE}/auth/me`);
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to check your sign-in.'));
  }
  return (await response.json()).user;
}

export async function signIn(email, password) {
  const response = await apiFetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to sign in.'));
  }
  return (await response.json()).user;
}

export async function signOut() {
  const response = await apiFetch(`${API_BASE}/auth/logout`, { method: 'POST' });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to sign out.'));
  }
}

export async function fetchBusinessUsers(businessId) {
  const response = await apiFetch(`${API_BASE}/businesses/${businessId}/users`);
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to load business users.'));
  }
  return response.json();
}

export async function fetchBusinesses() {
  const response = await apiFetch(`${API_BASE}/businesses`);
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to load businesses from the database.'));
  }
  const data = await response.json();
  return Array.isArray(data) ? data.map(normalizeBusiness) : [];
}

export async function createBusiness(business) {
  const payload = {
    businessName: business.name.trim(),
    gstin: business.gstin.trim().toUpperCase(),
    pan: business.pan.trim().toUpperCase(),
    email: business.email.trim() || null,
    phone: business.phone.trim() || null,
    owner: business.owner ?? null,
  };

  const response = await apiFetch(`${API_BASE}/businesses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to register business.'));
  }

  const created = await response.json();
  return normalizeBusiness(created);
}

function normalizePurchaseEntry(item) {
  return {
    id: item.id ?? item.Id,
    businessId: item.businessId ?? item.BusinessId,
    supplierName: item.supplierName ?? item.SupplierName ?? '',
    supplierGstin: item.supplierGstin ?? item.SupplierGstin ?? '',
    invoiceNumber: item.invoiceNumber ?? item.InvoiceNumber ?? '',
    invoiceDate: item.invoiceDate ?? item.InvoiceDate ?? '',
    financialYear: item.financialYear ?? item.FinancialYear ?? '',
    invoicePeriod: item.invoicePeriod ?? item.InvoicePeriod ?? '',
    purchaseRegisterPeriod: item.purchaseRegisterPeriod ?? item.PurchaseRegisterPeriod ?? '',
    gstr2bPeriod: item.gstr2bPeriod ?? item.Gstr2bPeriod ?? '',
    taxableValue: Number(item.taxableValue ?? item.TaxableValue ?? 0),
    igst: Number(item.igst ?? item.Igst ?? 0),
    cgst: Number(item.cgst ?? item.Cgst ?? 0),
    sgst: Number(item.sgst ?? item.Sgst ?? 0),
    createdAt: item.createdAt ?? item.CreatedAt ?? null,
  };
}

export async function fetchPurchaseRegister(businessId, { period = '', financialYear = '' } = {}) {
  const params = new URLSearchParams();
  if (period) params.set('period', period);
  if (financialYear) params.set('financialYear', financialYear);
  const qs = params.toString() ? `?${params.toString()}` : '';

  const response = await apiFetch(`${API_BASE}/businesses/${businessId}/purchase-register${qs}`);
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to load purchase invoices from the database.'));
  }
  const data = await response.json();
  return Array.isArray(data) ? data.map(normalizePurchaseEntry) : [];
}

export async function createPurchaseRegisterEntry(businessId, entry) {
  const payload = {
    supplierName: entry.supplierName?.trim() || null,
    supplierGstin: entry.supplierGstin.trim().toUpperCase(),
    invoiceNumber: entry.invoiceNumber.trim(),
    invoiceDate: entry.invoiceDate,
    financialYear: entry.financialYear?.trim() || '',
    invoicePeriod: entry.invoicePeriod?.trim() || '',
    purchaseRegisterPeriod: entry.purchaseRegisterPeriod?.trim() || '',
    gstr2bPeriod: entry.gstr2bPeriod?.trim() || null,
    taxableValue: Number(entry.taxableValue) || 0,
    igst: Number(entry.igst) || 0,
    cgst: Number(entry.cgst) || 0,
    sgst: Number(entry.sgst) || 0,
  };

  const response = await apiFetch(`${API_BASE}/businesses/${businessId}/purchase-register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to save purchase invoice.'));
  }

  const created = await response.json();
  return normalizePurchaseEntry(created);
}

export async function bulkUploadPurchaseRegister(businessId, entries) {
  const response = await apiFetch(`${API_BASE}/businesses/${businessId}/purchase-register/bulk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(entries),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to upload purchase register file.'));
  }

  return response.json();
}

function normalizeGstr2bEntry(item) {
  return {
    id: item.id ?? item.Id,
    businessId: item.businessId ?? item.BusinessId,
    supplierName: item.supplierName ?? item.SupplierName ?? '',
    supplierGstin: item.supplierGstin ?? item.SupplierGstin ?? '',
    invoiceNumber: item.invoiceNumber ?? item.InvoiceNumber ?? '',
    invoiceDate: item.invoiceDate ?? item.InvoiceDate ?? '',
    financialYear: item.financialYear ?? item.FinancialYear ?? '',
    invoicePeriod: item.invoicePeriod ?? item.InvoicePeriod ?? '',
    gstr2bPeriod: item.gstr2bPeriod ?? item.Gstr2bPeriod ?? '',
    taxableValue: Number(item.taxableValue ?? item.TaxableValue ?? 0),
    igst: Number(item.igst ?? item.Igst ?? 0),
    cgst: Number(item.cgst ?? item.Cgst ?? 0),
    sgst: Number(item.sgst ?? item.Sgst ?? 0),
    itcAvailability: item.itcAvailability ?? item.ItcAvailability ?? 'Yes',
    createdAt: item.createdAt ?? item.CreatedAt ?? null,
  };
}

export async function fetchGstr2b(businessId, { period = '', financialYear = '' } = {}) {
  const params = new URLSearchParams();
  if (period) params.set('period', period);
  if (financialYear) params.set('financialYear', financialYear);
  const qs = params.toString() ? `?${params.toString()}` : '';

  const response = await apiFetch(`${API_BASE}/businesses/${businessId}/gstr2b${qs}`);
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to load GSTR-2B records from the database.'));
  }
  const data = await response.json();
  return Array.isArray(data) ? data.map(normalizeGstr2bEntry) : [];
}

export async function createGstr2bEntry(businessId, entry) {
  const payload = {
    supplierName: entry.supplierName?.trim() || null,
    supplierGstin: entry.supplierGstin.trim().toUpperCase(),
    invoiceNumber: entry.invoiceNumber.trim(),
    invoiceDate: entry.invoiceDate,
    financialYear: entry.financialYear?.trim() || '',
    invoicePeriod: entry.invoicePeriod?.trim() || '',
    gstr2bPeriod: entry.gstr2bPeriod?.trim() || '',
    taxableValue: Number(entry.taxableValue) || 0,
    igst: Number(entry.igst) || 0,
    cgst: Number(entry.cgst) || 0,
    sgst: Number(entry.sgst) || 0,
    itcAvailability: entry.itcAvailability?.trim() || 'Yes',
  };

  const response = await apiFetch(`${API_BASE}/businesses/${businessId}/gstr2b`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to save GSTR-2B record.'));
  }

  const created = await response.json();
  return normalizeGstr2bEntry(created);
}

export async function bulkUploadGstr2b(businessId, entries) {
  const response = await apiFetch(`${API_BASE}/businesses/${businessId}/gstr2b/bulk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(entries),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to upload GSTR-2B file.'));
  }

  return response.json();
}

export async function fetchReconciliation(
  businessId,
  { financialYear = '', period = '', tolerance = 1, includeLocked = false } = {}
) {
  const params = new URLSearchParams();
  if (financialYear) params.set('financialYear', financialYear);
  if (period) params.set('period', period);
  if (tolerance !== '' && tolerance !== null && tolerance !== undefined) {
    params.set('tolerance', String(tolerance));
  }
  if (includeLocked) params.set('includeLocked', 'true');
  const qs = params.toString() ? `?${params.toString()}` : '';

  const response = await apiFetch(`${API_BASE}/businesses/${businessId}/reconciliation${qs}`);
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to run GST reconciliation.'));
  }
  return response.json();
}

export async function fetchGstReturns(businessId) {
  const response = await apiFetch(`${API_BASE}/businesses/${businessId}/gst-returns`);
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to load GST returns.'));
  }
  return response.json();
}

export async function fetchGstReturnDetail(businessId, returnId) {
  const response = await apiFetch(`${API_BASE}/businesses/${businessId}/gst-returns/${returnId}`);
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to load GST return details.'));
  }
  return response.json();
}

export async function generateGstReturn(businessId, payload) {
  const response = await apiFetch(`${API_BASE}/businesses/${businessId}/gst-returns/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to generate GSTR-3B draft.'));
  }
  return response.json();
}

export async function updateGstReturn(businessId, returnId, payload) {
  const response = await apiFetch(`${API_BASE}/businesses/${businessId}/gst-returns/${returnId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to update GST return.'));
  }
  return response.json();
}

export async function deleteGstReturn(businessId, returnId) {
  const response = await apiFetch(`${API_BASE}/businesses/${businessId}/gst-returns/${returnId}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to delete draft return.'));
  }
}

function normalizeSalesInvoice(item) {
  return {
    id: item.id ?? item.Id,
    businessId: item.businessId ?? item.BusinessId,
    customerName: item.customerName ?? item.CustomerName ?? '',
    customerGstin: item.customerGstin ?? item.CustomerGstin ?? '',
    supplyType: item.supplyType ?? item.SupplyType ?? 'B2C',
    invoiceNumber: item.invoiceNumber ?? item.InvoiceNumber ?? '',
    invoiceDate: item.invoiceDate ?? item.InvoiceDate ?? '',
    financialYear: item.financialYear ?? item.FinancialYear ?? '',
    invoicePeriod: item.invoicePeriod ?? item.InvoicePeriod ?? '',
    placeOfSupply: item.placeOfSupply ?? item.PlaceOfSupply ?? '',
    taxableValue: Number(item.taxableValue ?? item.TaxableValue ?? 0),
    igst: Number(item.igst ?? item.Igst ?? 0),
    cgst: Number(item.cgst ?? item.Cgst ?? 0),
    sgst: Number(item.sgst ?? item.Sgst ?? 0),
    createdAt: item.createdAt ?? item.CreatedAt ?? null,
  };
}

export async function fetchSalesInvoices(businessId, { period = '', financialYear = '' } = {}) {
  const params = new URLSearchParams();
  if (period) params.set('period', period);
  if (financialYear) params.set('financialYear', financialYear);
  const qs = params.toString() ? `?${params.toString()}` : '';

  const response = await apiFetch(`${API_BASE}/businesses/${businessId}/sales-invoices${qs}`);
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to load sales invoices.'));
  }
  const data = await response.json();
  return Array.isArray(data) ? data.map(normalizeSalesInvoice) : [];
}

export async function createSalesInvoice(businessId, entry) {
  const payload = {
    customerName: entry.customerName.trim(),
    customerGstin: entry.customerGstin?.trim().toUpperCase() || null,
    invoiceNumber: entry.invoiceNumber.trim(),
    invoiceDate: entry.invoiceDate,
    financialYear: entry.financialYear?.trim() || '',
    invoicePeriod: entry.invoicePeriod?.trim() || '',
    placeOfSupply: entry.placeOfSupply?.trim() || null,
    taxableValue: Number(entry.taxableValue) || 0,
    igst: Number(entry.igst) || 0,
    cgst: Number(entry.cgst) || 0,
    sgst: Number(entry.sgst) || 0,
  };

  const response = await apiFetch(`${API_BASE}/businesses/${businessId}/sales-invoices`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to save sales invoice.'));
  }
  const created = await response.json();
  return normalizeSalesInvoice(created);
}

export async function bulkUploadSalesInvoices(businessId, entries) {
  const response = await apiFetch(`${API_BASE}/businesses/${businessId}/sales-invoices/bulk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(entries),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to upload sales invoices file.'));
  }
  return response.json();
}

export async function fetchGstr1Json(businessId, { returnId = null, period = '', financialYear = '' } = {}) {
  const params = new URLSearchParams();
  if (returnId) params.set('returnId', String(returnId));
  if (period) params.set('period', period);
  if (financialYear) params.set('financialYear', financialYear);
  const qs = params.toString() ? `?${params.toString()}` : '';

  const response = await apiFetch(`${API_BASE}/businesses/${businessId}/gstr1/json${qs}`);
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to generate GSTR-1 JSON.'));
  }
  return response.json();
}
