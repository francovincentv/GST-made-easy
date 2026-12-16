const API_BASE = '/api';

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

export async function fetchBusinesses() {
  const response = await fetch(`${API_BASE}/businesses`);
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
  };

  const response = await fetch(`${API_BASE}/businesses`, {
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
