import { useEffect, useState } from 'react'
import * as XLSX from 'xlsx'
import {
  deleteGstReturn,
  fetchGstr1Json,
  fetchGstReturnDetail,
  fetchGstReturns,
  generateGstReturn,
  updateGstReturn,
} from './api'

function formatInr(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0)
}

function defaultPeriod() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

function statusBadgeClass(status) {
  if (status === 'Filed') return 'recon-badge matched'
  if (status === 'Locked') return 'recon-badge missing-pr'
  return 'recon-badge mismatched'
}

function GstReturns({ selectedBusiness }) {
  const [returns, setReturns] = useState([])
  const [activeReturn, setActiveReturn] = useState(null)
  const [loading, setLoading] = useState(true)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const [returnPeriod, setReturnPeriod] = useState(defaultPeriod)
  const [tolerance, setTolerance] = useState('1')

  const [outwardForm, setOutwardForm] = useState({
    outwardTaxableValue: '0',
    outwardIgst: '0',
    outwardCgst: '0',
    outwardSgst: '0',
  })

  function syncOutwardForm(ret) {
    setOutwardForm({
      outwardTaxableValue: String(ret?.outwardTaxableValue ?? 0),
      outwardIgst: String(ret?.outwardIgst ?? 0),
      outwardCgst: String(ret?.outwardCgst ?? 0),
      outwardSgst: String(ret?.outwardSgst ?? 0),
    })
  }

  async function loadReturns(selectId = null) {
    if (!selectedBusiness?.id) return
    setLoading(true)
    setError('')
    try {
      const list = await fetchGstReturns(selectedBusiness.id)
      setReturns(list)
      const targetId = selectId ?? activeReturn?.id ?? list[0]?.id ?? null
      if (targetId && list.some(r => r.id === targetId)) {
        const detail = await fetchGstReturnDetail(selectedBusiness.id, targetId)
        setActiveReturn(detail)
        syncOutwardForm(detail)
      } else {
        setActiveReturn(null)
      }
    } catch (err) {
      setError(err.message || 'Failed to load GST returns.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadReturns()
  }, [selectedBusiness?.id])

  async function selectReturn(id) {
    setError('')
    setMessage('')
    try {
      const detail = await fetchGstReturnDetail(selectedBusiness.id, id)
      setActiveReturn(detail)
      syncOutwardForm(detail)
    } catch (err) {
      setError(err.message || 'Failed to load return details.')
    }
  }

  async function handleGenerate(e) {
    if (e) e.preventDefault()
    setError('')
    setMessage('')
    setWorking(true)
    try {
      const periodToUse = e ? returnPeriod.trim() : activeReturn.returnPeriod
      const generated = await generateGstReturn(selectedBusiness.id, {
        returnPeriod: periodToUse,
        tolerance: tolerance === '' ? 1 : Number(tolerance),
      })
      setActiveReturn(generated)
      syncOutwardForm(generated)
      setMessage(
        `GSTR-3B draft for ${generated.returnPeriod} generated with ${generated.matchedInvoiceCount} matched invoice${generated.matchedInvoiceCount === 1 ? '' : 's'}.`
      )
      await loadReturns(generated.id)
    } catch (err) {
      setError(err.message || 'Failed to generate GSTR-3B draft.')
    } finally {
      setWorking(false)
    }
  }

  async function handleSaveOutward(e) {
    e.preventDefault()
    if (!activeReturn) return
    setError('')
    setMessage('')
    setWorking(true)
    try {
      const updated = await updateGstReturn(selectedBusiness.id, activeReturn.id, {
        outwardTaxableValue: Number(outwardForm.outwardTaxableValue) || 0,
        outwardIgst: Number(outwardForm.outwardIgst) || 0,
        outwardCgst: Number(outwardForm.outwardCgst) || 0,
        outwardSgst: Number(outwardForm.outwardSgst) || 0,
      })
      setActiveReturn(updated)
      syncOutwardForm(updated)
      setMessage('Table 3.1 outward tax saved and net tax payable recalculated.')
      await loadReturns(updated.id)
    } catch (err) {
      setError(err.message || 'Failed to save outward tax.')
    } finally {
      setWorking(false)
    }
  }

  async function handleStatusAction(action) {
    if (!activeReturn) return
    setError('')
    setMessage('')
    setWorking(true)
    try {
      const updated = await updateGstReturn(selectedBusiness.id, activeReturn.id, { action })
      setActiveReturn(updated)
      syncOutwardForm(updated)
      if (action === 'lock') {
        setMessage(`GSTR-3B for ${updated.returnPeriod} is now Locked. Claimed Purchase Register and GSTR-2B rows are protected from edits.`)
      } else if (action === 'file') {
        setMessage(`GSTR-3B for ${updated.returnPeriod} marked as Filed.`)
      } else {
        setMessage(`GSTR-3B for ${updated.returnPeriod} unlocked back to Draft.`)
      }
      await loadReturns(updated.id)
    } catch (err) {
      setError(err.message || 'Failed to update return status.')
    } finally {
      setWorking(false)
    }
  }

  async function handleDeleteDraft() {
    if (!activeReturn || activeReturn.status !== 'Draft') return
    setError('')
    setMessage('')
    setWorking(true)
    try {
      const deletedPeriod = activeReturn.returnPeriod
      await deleteGstReturn(selectedBusiness.id, activeReturn.id)
      setActiveReturn(null)
      setMessage(`Draft GSTR-3B for ${deletedPeriod} deleted and its claimed invoices released.`)
      await loadReturns(null)
    } catch (err) {
      setError(err.message || 'Failed to delete draft return.')
    } finally {
      setWorking(false)
    }
  }

  function handleDownloadGstnJson() {
    if (!activeReturn) return
    const [yyyy, mm] = String(activeReturn.returnPeriod || '').split('-')
    const retPeriod = mm && yyyy ? `${mm}${yyyy}` : activeReturn.returnPeriod
    const gstin = (selectedBusiness?.gstin || '').trim().toUpperCase()
    const round2 = v => Math.round((Number(v) || 0) * 100) / 100

    const payload = {
      gstin,
      ret_period: retPeriod,
      sup_details: {
        osup_det: {
          txval: round2(activeReturn.outwardTaxableValue),
          iamt: round2(activeReturn.outwardIgst),
          camt: round2(activeReturn.outwardCgst),
          samt: round2(activeReturn.outwardSgst),
          csamt: 0,
        },
        osup_zero: { txval: 0, iamt: 0, csamt: 0 },
        osup_nil_exmp: { txval: 0 },
        isup_rev: { txval: 0, iamt: 0, camt: 0, samt: 0, csamt: 0 },
        osup_nongst: { txval: 0 },
      },
      itc_elg: {
        itc_avl: [
          { ty: 'IMPG', iamt: 0, camt: 0, samt: 0, csamt: 0 },
          { ty: 'IMPS', iamt: 0, camt: 0, samt: 0, csamt: 0 },
          { ty: 'ISRC', iamt: 0, camt: 0, samt: 0, csamt: 0 },
          { ty: 'ISD', iamt: 0, camt: 0, samt: 0, csamt: 0 },
          {
            ty: 'OTH',
            iamt: round2(activeReturn.eligibleIgst),
            camt: round2(activeReturn.eligibleCgst),
            samt: round2(activeReturn.eligibleSgst),
            csamt: 0,
          },
        ],
        itc_rev: [
          { ty: 'RUL', iamt: 0, camt: 0, samt: 0, csamt: 0 },
          { ty: 'OTH', iamt: 0, camt: 0, samt: 0, csamt: 0 },
        ],
        itc_net: {
          iamt: round2(activeReturn.eligibleIgst),
          camt: round2(activeReturn.eligibleCgst),
          samt: round2(activeReturn.eligibleSgst),
          csamt: 0,
        },
        itc_inelg: [
          { ty: 'RUL', iamt: 0, camt: 0, samt: 0, csamt: 0 },
          { ty: 'OTH', iamt: 0, camt: 0, samt: 0, csamt: 0 },
        ],
      },
    }

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `GSTR3B_${gstin || 'BUSINESS'}_${retPeriod}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    setMessage(`Downloaded GSTN GSTR-3B JSON (${a.download}) for Prepare Offline upload.`)
  }

  async function handleDownloadGstr1Json() {
    if (!activeReturn || !selectedBusiness?.id) return
    setError('')
    setMessage('')
    try {
      const payload = await fetchGstr1Json(selectedBusiness.id, {
        returnId: activeReturn.id,
      })
      const gstin = (payload.gstin || selectedBusiness.gstin || 'BUSINESS').toUpperCase()
      const fp = payload.fp || activeReturn.returnPeriod.replace('-', '')
      const filename = `GSTR1_${gstin}_${fp}.json`
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      const b2bCount = (payload.b2b || []).reduce((sum, g) => sum + (g.inv?.length || 0), 0)
      const b2clCount = (payload.b2cl || []).reduce((sum, g) => sum + (g.inv?.length || 0), 0)
      const b2csCount = (payload.b2cs || []).length
      setMessage(`Downloaded GSTN GSTR-1 JSON (${filename}) — ${b2bCount} B2B, ${b2clCount} B2CL, ${b2csCount} B2CS summary row${b2csCount === 1 ? '' : 's'}.`)
    } catch (err) {
      setError(err.message || 'Failed to generate GSTR-1 JSON.')
    }
  }

  function handleExportExcel() {
    if (!activeReturn) return
    const summaryRows = [
      {
        Section: 'Table 3.1 — Outward Supplies',
        TaxableValue: activeReturn.outwardTaxableValue,
        IGST: activeReturn.outwardIgst,
        CGST: activeReturn.outwardCgst,
        SGST: activeReturn.outwardSgst,
      },
      {
        Section: 'Table 4(A)(5) — Eligible ITC (Matched)',
        TaxableValue: activeReturn.eligibleTaxableValue,
        IGST: activeReturn.eligibleIgst,
        CGST: activeReturn.eligibleCgst,
        SGST: activeReturn.eligibleSgst,
      },
      {
        Section: 'Net Tax Payable (Cash Ledger)',
        TaxableValue: '',
        IGST: activeReturn.netIgstPayable,
        CGST: activeReturn.netCgstPayable,
        SGST: activeReturn.netSgstPayable,
      },
    ]

    const itemRows = (activeReturn.items || []).map(item => ({
      'Supplier Name': item.supplierName || '',
      'Supplier GSTIN': item.supplierGstin,
      'Invoice Number': item.invoiceNumber,
      'Invoice Date': item.invoiceDate,
      'Financial Year': item.financialYear,
      'Claimed Taxable Value': item.claimedTaxableValue,
      'Claimed IGST': item.claimedIgst,
      'Claimed CGST': item.claimedCgst,
      'Claimed SGST': item.claimedSgst,
      'Match Status': item.matchStatus,
      'Claim Action': item.claimAction,
    }))

    const salesRows = (activeReturn.salesItems || []).map(item => ({
      Type: item.supplyType,
      'Customer Name': item.customerName,
      'Customer GSTIN': item.customerGstin || '',
      'Invoice Number': item.invoiceNumber,
      'Invoice Date': item.invoiceDate,
      Period: item.invoicePeriod,
      'Taxable Value': item.taxableValue,
      IGST: item.igst,
      CGST: item.cgst,
      SGST: item.sgst,
    }))

    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'GSTR3B_Summary')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(salesRows), 'Reported_Sales')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(itemRows), 'Claimed_Purchases')
    XLSX.writeFile(wb, `GSTR3B-${activeReturn.returnPeriod}.xlsx`)
  }

  return (
    <div className="business-page">
      <div className="business-title">
        <div>
          <h1>GST Returns (GSTR-3B)</h1>
          <p>
            Generate, lock, and export GSTR-3B returns from reconciled Purchase Register & GSTR-2B matches.
          </p>
        </div>
      </div>

      {message && (
        <div className="success-message">
          <span>{message}</span>
          <button type="button" onClick={() => setMessage('')}>×</button>
        </div>
      )}

      {error && (
        <div className="error-message">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}>×</button>
        </div>
      )}

      <section className="business-panel">
        <div className="panel-heading purchase-table-header">
          <div>
            <h2>Generate GSTR-3B Draft</h2>
            <p className="subtext">
              Pulls all unclaimed Matched invoices with ITC Availability = Yes into Table 4(A)(5).
            </p>
          </div>

          <form className="filter-bar" onSubmit={handleGenerate}>
            <input
              required
              maxLength="7"
              value={returnPeriod}
              onChange={e => setReturnPeriod(e.target.value)}
              placeholder="Period (YYYY-MM)"
            />
            <input
              type="number"
              min="0"
              step="0.5"
              value={tolerance}
              onChange={e => setTolerance(e.target.value)}
              placeholder="Tolerance ₹"
              title="Matching tolerance in ₹"
              style={{ width: 105 }}
            />
            <button type="submit" className="primary-btn" disabled={working}>
              {working ? 'Generating...' : '+ Generate Draft'}
            </button>
          </form>
        </div>
      </section>

      {returns.length > 0 && (
        <div className="recon-tabs">
          {returns.map(r => (
            <button
              key={r.id}
              type="button"
              className={activeReturn?.id === r.id ? 'recon-tab active' : 'recon-tab'}
              onClick={() => selectReturn(r.id)}
            >
              {r.returnType} · {r.returnPeriod}
              <span>{r.status}</span>
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <section className="business-panel">
          <p className="subtext">Loading GST returns...</p>
        </section>
      ) : !activeReturn ? (
        <section className="business-panel">
          <p className="subtext">
            No GSTR-3B returns generated yet. Choose a return period above and click + Generate Draft to create one from your matched invoices.
          </p>
        </section>
      ) : (
        <>
          <section className="business-panel">
            <div className="panel-heading purchase-table-header">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <h2>{activeReturn.returnType} — Period {activeReturn.returnPeriod}</h2>
                  <span className={statusBadgeClass(activeReturn.status)}>
                    {activeReturn.status}
                  </span>
                </div>
                <p className="subtext">
                  FY {activeReturn.financialYear} · {activeReturn.salesItems?.length ?? 0} sales invoice
                  {(activeReturn.salesItems?.length ?? 0) === 1 ? '' : 's'} reported · {activeReturn.matchedInvoiceCount} matched purchase
                  {activeReturn.matchedInvoiceCount === 1 ? '' : 's'} claimed
                </p>
              </div>

              <div className="purchase-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={handleDownloadGstr1Json}
                >
                  ↓ GSTR-1 JSON
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={handleDownloadGstnJson}
                >
                  ↓ GSTR-3B JSON
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={handleExportExcel}
                >
                  ↓ Export GSTR-3B Excel
                </button>

                {activeReturn.status === 'Draft' && (
                  <>
                    <button
                      type="button"
                      className="secondary-btn"
                      disabled={working}
                      onClick={() => handleGenerate(null)}
                    >
                      ↻ Refresh Matches
                    </button>
                    <button
                      type="button"
                      className="primary-btn"
                      disabled={working}
                      onClick={() => handleStatusAction('lock')}
                    >
                      Lock Return
                    </button>
                    <button
                      type="button"
                      className="secondary-btn"
                      disabled={working}
                      onClick={handleDeleteDraft}
                    >
                      Delete Draft
                    </button>
                  </>
                )}

                {activeReturn.status === 'Locked' && (
                  <>
                    <button
                      type="button"
                      className="secondary-btn"
                      disabled={working}
                      onClick={() => handleStatusAction('unlock')}
                    >
                      Unlock to Draft
                    </button>
                    <button
                      type="button"
                      className="primary-btn"
                      disabled={working}
                      onClick={() => handleStatusAction('file')}
                    >
                      Mark as Filed
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="table-scroll" style={{ marginTop: 16 }}>
              <table className="users-table purchase-table">
                <thead>
                  <tr>
                    <th>GSTR-3B SECTION</th>
                    <th className="num">TAXABLE VALUE</th>
                    <th className="num">IGST</th>
                    <th className="num">CGST</th>
                    <th className="num">SGST</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>Table 3.1 — Outward Supplies (Output Tax)</strong></td>
                    <td className="num">{formatInr(activeReturn.outwardTaxableValue)}</td>
                    <td className="num">{formatInr(activeReturn.outwardIgst)}</td>
                    <td className="num">{formatInr(activeReturn.outwardCgst)}</td>
                    <td className="num">{formatInr(activeReturn.outwardSgst)}</td>
                  </tr>
                  <tr>
                    <td><strong>Table 4(A)(5) — Eligible ITC (from Matched Invoices)</strong></td>
                    <td className="num">{formatInr(activeReturn.eligibleTaxableValue)}</td>
                    <td className="num diff-ok">{formatInr(activeReturn.eligibleIgst)}</td>
                    <td className="num diff-ok">{formatInr(activeReturn.eligibleCgst)}</td>
                    <td className="num diff-ok">{formatInr(activeReturn.eligibleSgst)}</td>
                  </tr>
                  <tr>
                    <td><strong>Net Tax Payable (Cash Ledger after IGST Set-Off)</strong></td>
                    <td className="num">—</td>
                    <td className="num"><strong>{formatInr(activeReturn.netIgstPayable)}</strong></td>
                    <td className="num"><strong>{formatInr(activeReturn.netCgstPayable)}</strong></td>
                    <td className="num"><strong>{formatInr(activeReturn.netSgstPayable)}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {activeReturn.status === 'Draft' && (
            <section className="business-panel">
              <h2>Table 3.1 — Outward Tax Liability (Optional)</h2>
              <p className="subtext" style={{ marginBottom: 14 }}>
                Enter your outward supplies tax for {activeReturn.returnPeriod} to calculate Net Tax Payable after ITC set-off.
              </p>
              <form onSubmit={handleSaveOutward}>
                <div className="amounts-grid">
                  <label>
                    Outward Taxable (₹)
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={outwardForm.outwardTaxableValue}
                      onChange={e =>
                        setOutwardForm({ ...outwardForm, outwardTaxableValue: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    Outward IGST (₹)
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={outwardForm.outwardIgst}
                      onChange={e =>
                        setOutwardForm({ ...outwardForm, outwardIgst: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    Outward CGST (₹)
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={outwardForm.outwardCgst}
                      onChange={e =>
                        setOutwardForm({ ...outwardForm, outwardCgst: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    Outward SGST (₹)
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={outwardForm.outwardSgst}
                      onChange={e =>
                        setOutwardForm({ ...outwardForm, outwardSgst: e.target.value })
                      }
                    />
                  </label>
                </div>
                <div className="form-actions">
                  <button type="submit" className="primary-btn" disabled={working}>
                    {working ? 'Saving...' : 'Recalculate Net Payable'}
                  </button>
                </div>
              </form>
            </section>
          )}

          <section className="business-panel">
            <h2>Reported Sales Invoices Snapshot ({activeReturn.salesItems?.length ?? 0})</h2>
            <p className="subtext">
              All unfiled Sales Invoices with period up to {activeReturn.returnPeriod} included in Table 3.1 (protected from double-reporting).
            </p>
            {!activeReturn.salesItems || activeReturn.salesItems.length === 0 ? (
              <p className="subtext" style={{ marginTop: 14 }}>
                No unfiled sales invoices found up to period {activeReturn.returnPeriod}.
              </p>
            ) : (
              <div className="table-scroll">
                <table className="users-table purchase-table">
                  <thead>
                    <tr>
                      <th>TYPE</th>
                      <th>CUSTOMER</th>
                      <th>GSTIN</th>
                      <th>INVOICE NO</th>
                      <th>DATE</th>
                      <th>PERIOD</th>
                      <th className="num">TAXABLE</th>
                      <th className="num">IGST</th>
                      <th className="num">CGST</th>
                      <th className="num">SGST</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeReturn.salesItems.map(item => (
                      <tr key={item.id}>
                        <td><span className="role-tag">{item.supplyType}</span></td>
                        <td><strong>{item.customerName}</strong></td>
                        <td>{item.customerGstin || '—'}</td>
                        <td>{item.invoiceNumber}</td>
                        <td>{item.invoiceDate}</td>
                        <td>{item.invoicePeriod}</td>
                        <td className="num">{formatInr(item.taxableValue)}</td>
                        <td className="num">{formatInr(item.igst)}</td>
                        <td className="num">{formatInr(item.cgst)}</td>
                        <td className="num">{formatInr(item.sgst)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="business-panel">
            <h2>Claimed Purchase Invoices Snapshot ({activeReturn.items?.length ?? 0})</h2>
            <p className="subtext">
              These Purchase Register and GSTR-2B records are linked to this return and protected from double-claiming.
            </p>
            {!activeReturn.items || activeReturn.items.length === 0 ? (
              <p className="subtext" style={{ marginTop: 14 }}>
                No unclaimed matched invoices were found for FY {activeReturn.financialYear}.
              </p>
            ) : (
              <div className="table-scroll">
                <table className="users-table purchase-table">
                  <thead>
                    <tr>
                      <th>SUPPLIER</th>
                      <th>GSTIN</th>
                      <th>INVOICE NO</th>
                      <th>DATE</th>
                      <th>FY</th>
                      <th className="num">TAXABLE</th>
                      <th className="num">IGST</th>
                      <th className="num">CGST</th>
                      <th className="num">SGST</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeReturn.items.map(item => (
                      <tr key={item.id}>
                        <td><strong>{item.supplierName || '—'}</strong></td>
                        <td>{item.supplierGstin}</td>
                        <td>{item.invoiceNumber}</td>
                        <td>{item.invoiceDate}</td>
                        <td>{item.financialYear}</td>
                        <td className="num">{formatInr(item.claimedTaxableValue)}</td>
                        <td className="num">{formatInr(item.claimedIgst)}</td>
                        <td className="num">{formatInr(item.claimedCgst)}</td>
                        <td className="num">{formatInr(item.claimedSgst)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}

export default GstReturns
