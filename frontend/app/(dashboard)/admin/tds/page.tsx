'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import toast from 'react-hot-toast'
import { useUser } from '@clerk/nextjs'
import api, { authHeaders } from '@/lib/axios'
import { abbreviateAmount } from '@/lib/format'

const formatINR = (value: number) => abbreviateAmount(Number(value || 0))

interface AdminQuarterSummary {
  quarter: number
  label: string
  tds_amount: number
  payment_count: number
  status: 'pending' | 'deposited'
  deposit_date: string | null
  challan_number: string | null
  deposit_id: string | null
}

interface AdminContractorSummary {
  contractor_id: string
  contractor_name: string
  pan_number: string | null
  pan_verified: boolean
  contractor_type: string
  tds_rate: number
  total_gross: number
  total_tds: number
  payment_count: number
  form_16a_status: 'pending' | 'generated' | 'sent'
}

interface AdminSummaryResponse {
  financial_year: string
  total_tds_collected: number
  total_gross_processed: number
  total_payments: number
  contractor_count: number
  pending_form_16a: number
  contractors: AdminContractorSummary[]
  quarterly_breakdown: AdminQuarterSummary[]
}

const getErrorMessage = (error: unknown, fallback: string) => {
  if (typeof error === 'object' && error && 'response' in error) {
    const maybeResponse = (error as { response?: { data?: { error?: string } } }).response
    if (maybeResponse?.data?.error) return maybeResponse.data.error
  }
  return fallback
}

export default function AdminTDSPage() {
  const { user, isLoaded } = useUser()
  const [data, setData] = useState<AdminSummaryResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedFY, setSelectedFY] = useState('')
  const [depositModal, setDepositModal] = useState<AdminQuarterSummary | null>(null)
  const [depositForm, setDepositForm] = useState({
    deposit_date: '',
    challan_number: '',
    notes: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [generatingId, setGeneratingId] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const now = new Date()
    const month = now.getMonth()
    const year = now.getFullYear()
    const fyStart = month >= 3 ? year : year - 1
    setSelectedFY(`${fyStart}-${String(fyStart + 1).slice(-2)}`)
  }, [])

  const fetchTDS = useCallback(async () => {
    if (!selectedFY || !isLoaded || !user?.id) return

    setLoading(true)
    try {
      const response = await api.get<AdminSummaryResponse>(`/api/tds/admin/summary?fy=${selectedFY}`, {
        headers: authHeaders(user.id),
      })
      setData(response.data)
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to load TDS data'))
    } finally {
      setLoading(false)
    }
  }, [isLoaded, selectedFY, user?.id])

  useEffect(() => {
    if (!selectedFY) return
    void fetchTDS()
  }, [selectedFY, fetchTDS])

  async function markDeposited() {
    if (!depositModal?.deposit_id) {
      toast.error('Missing deposit record id')
      return
    }

    if (!depositForm.deposit_date || !depositForm.challan_number) {
      toast.error('Deposit date and challan number are required')
      return
    }

    setSubmitting(true)
    try {
      if (!user?.id) {
        toast.error('Unauthorized')
        return
      }
      await api.put(`/api/tds/admin/deposit/${depositModal.deposit_id}/mark`, depositForm, {
        headers: authHeaders(user.id),
      })
      toast.success(`Q${depositModal.quarter} TDS marked as deposited`)
      setDepositModal(null)
      setDepositForm({ deposit_date: '', challan_number: '', notes: '' })
      void fetchTDS()
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to update'))
    } finally {
      setSubmitting(false)
    }
  }

  async function generateForm16A(contractorId: string, contractorName: string) {
    if (!user?.id) {
      toast.error('Unauthorized')
      return
    }
    setGeneratingId(contractorId)
    try {
      await api.post('/api/tds/admin/form16a/generate', {
        contractor_id: contractorId,
        financial_year: selectedFY,
      }, {
        headers: authHeaders(user.id),
      })
      toast.success(`Form 16A generated for ${contractorName}`)
      void fetchTDS()
    } catch (error) {
      toast.error(getErrorMessage(error, 'Generation failed'))
    } finally {
      setGeneratingId(null)
    }
  }

  useEffect(() => {
    if (!data || loading) return

    const ctx = gsap.context(() => {
      gsap.from('.admin-tds-card', {
        y: 20,
        opacity: 0,
        stagger: 0.08,
        duration: 0.4,
        ease: 'back.out(1.4)',
      })
      gsap.from('.quarter-card', {
        scale: 0.95,
        opacity: 0,
        stagger: 0.1,
        duration: 0.35,
        delay: 0.3,
        ease: 'back.out(1.4)',
      })
    }, containerRef)

    return () => ctx.revert()
  }, [data, loading])

  const tdsData = data
  const now = new Date()
  const month = now.getMonth()
  const year = now.getFullYear()
  const fyStart = month >= 3 ? year : year - 1
  const fyOptions = [
    `${fyStart}-${String(fyStart + 1).slice(-2)}`,
    `${fyStart - 1}-${String(fyStart).slice(-2)}`,
    `${fyStart - 2}-${String(fyStart - 1).slice(-2)}`,
  ]

  return (
    <div ref={containerRef} style={{ padding: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '28px', gap: '10px', flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontFamily: 'Syne', fontSize: '24px', fontWeight: '800', color: 'var(--text)', margin: '0 0 6px' }}>
            TDS Management
          </h1>
          <p style={{ fontSize: '14px', color: 'var(--text-muted)', margin: 0 }}>
            Tax Deducted at Source - Section 194C compliance dashboard
          </p>
        </div>
        <select
          value={selectedFY}
          onChange={(event) => setSelectedFY(event.target.value)}
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            color: 'var(--text)',
            borderRadius: '8px',
            padding: '10px 16px',
            fontSize: '14px',
            cursor: 'pointer',
            fontWeight: '600',
          }}
        >
          {fyOptions.map((fy) => (
            <option key={fy} value={fy}>
              FY {fy}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div>
          {[1, 2, 3, 4].map((item) => (
            <div
              key={item}
              style={{
                height: '80px',
                borderRadius: '10px',
                background: 'var(--border)',
                marginBottom: '12px',
                animation: 'skeleton-pulse 1.5s ease-in-out infinite',
              }}
            />
          ))}
        </div>
      ) : (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))',
              gap: '16px',
              marginBottom: '28px',
            }}
          >
            {[
              {
                label: 'TOTAL TDS COLLECTED',
                value: formatINR(tdsData?.total_tds_collected || 0),
                color: 'var(--primary)',
                sub: `FY ${selectedFY}`,
              },
              {
                label: 'TOTAL GROSS PROCESSED',
                value: formatINR(tdsData?.total_gross_processed || 0),
                color: 'var(--text)',
                sub: `${tdsData?.total_payments || 0} payments`,
              },
              {
                label: 'CONTRACTORS PAID',
                value: String(tdsData?.contractor_count || 0),
                color: 'var(--text)',
                sub: 'Unique deductees',
              },
              {
                label: 'PENDING FORM 16A',
                value: String(tdsData?.pending_form_16a || 0),
                color: (tdsData?.pending_form_16a || 0) > 0 ? '#F97316' : '#22C55E',
                sub: (tdsData?.pending_form_16a || 0) > 0 ? 'Action needed' : 'All generated',
              },
            ].map((card, index) => (
              <div
                key={index}
                className="admin-tds-card"
                style={{
                  background: 'var(--card)',
                  border: '1px solid var(--border)',
                  borderRadius: '12px',
                  padding: '18px',
                  borderLeft: `4px solid ${card.color}`,
                }}
              >
                <p
                  style={{
                    fontSize: '10px',
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    margin: '0 0 8px',
                    fontWeight: '600',
                  }}
                >
                  {card.label}
                </p>
                <p style={{ fontFamily: 'Syne', fontSize: '26px', fontWeight: '800', color: card.color, margin: '0 0 4px' }}>
                  {card.value}
                </p>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0 }}>{card.sub}</p>
              </div>
            ))}
          </div>

          <div
            style={{
              background: 'var(--card)',
              border: '1px solid var(--border)',
              borderRadius: '12px',
              padding: '22px',
              marginBottom: '28px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', gap: '8px', flexWrap: 'wrap' }}>
              <h3 style={{ fontFamily: 'Syne', fontSize: '16px', fontWeight: '700', color: 'var(--text)', margin: 0 }}>
                Quarterly TDS Deposit Tracker - FY {selectedFY}
              </h3>
              <span
                style={{
                  fontSize: '12px',
                  color: 'var(--text-muted)',
                  background: 'rgba(59,130,246,0.1)',
                  padding: '4px 10px',
                  borderRadius: '20px',
                  border: '1px solid rgba(59,130,246,0.2)',
                }}
              >
                Due: 7th of following month after quarter end
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: '14px' }}>
              {(tdsData?.quarterly_breakdown || []).map((quarter) => (
                <div
                  key={quarter.quarter}
                  className="quarter-card"
                  style={{
                    background: 'var(--surface)',
                    borderRadius: '10px',
                    padding: '18px',
                    border: `2px solid ${
                      quarter.status === 'deposited' ? 'rgba(34,197,94,0.4)' : 'rgba(245,166,35,0.3)'
                    }`,
                    position: 'relative',
                  }}
                >
                  <span
                    style={{
                      position: 'absolute',
                      top: '10px',
                      right: '10px',
                      fontSize: '10px',
                      padding: '3px 8px',
                      borderRadius: '20px',
                      background:
                        quarter.status === 'deposited'
                          ? 'rgba(34,197,94,0.15)'
                          : 'rgba(245,166,35,0.15)',
                      color: quarter.status === 'deposited' ? '#22C55E' : '#F97316',
                      border: `1px solid ${
                        quarter.status === 'deposited'
                          ? 'rgba(34,197,94,0.4)'
                          : 'rgba(245,166,35,0.4)'
                      }`,
                      fontWeight: '600',
                    }}
                  >
                    {quarter.status === 'deposited' ? 'Deposited' : 'Pending'}
                  </span>
                  <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: '0 0 8px', fontWeight: '600' }}>
                    {quarter.label}
                  </p>
                  <p style={{ fontFamily: 'Syne', fontSize: '20px', fontWeight: '700', color: 'var(--primary)', margin: '0 0 6px' }}>
                    {formatINR(quarter.tds_amount)}
                  </p>
                  <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: '0 0 12px' }}>
                    {quarter.payment_count} payments
                  </p>

                  {quarter.status === 'deposited' ? (
                    <div>
                      <p style={{ fontSize: '11px', color: '#22C55E', margin: '0 0 2px' }}>
                        {quarter.deposit_date
                          ? new Date(quarter.deposit_date).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })
                          : 'Date not recorded'}
                      </p>
                      {quarter.challan_number && (
                        <p
                          style={{
                            fontSize: '11px',
                            color: 'var(--text-muted)',
                            margin: 0,
                            fontFamily: 'monospace',
                          }}
                        >
                          Challan: {quarter.challan_number}
                        </p>
                      )}
                    </div>
                  ) : quarter.tds_amount > 0 ? (
                    <button
                      onClick={() => {
                        setDepositModal(quarter)
                        setDepositForm({
                          deposit_date: new Date().toISOString().split('T')[0] || '',
                          challan_number: '',
                          notes: '',
                        })
                      }}
                      style={{
                        width: '100%',
                        padding: '8px 0',
                        fontSize: '12px',
                        fontWeight: '600',
                        background: 'var(--primary)',
                        color: '#000',
                        border: 'none',
                        borderRadius: '6px',
                        cursor: 'pointer',
                      }}
                    >
                      Mark as Deposited
                    </button>
                  ) : (
                    <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: 0 }}>
                      No payments this quarter
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '12px', overflow: 'hidden' }}>
            <div
              style={{
                padding: '18px 20px',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
                flexWrap: 'wrap',
              }}
            >
              <h3 style={{ fontFamily: 'Syne', fontSize: '16px', fontWeight: '700', color: 'var(--text)', margin: 0 }}>
                Contractor TDS Summary and Form 16A - FY {selectedFY}
              </h3>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                {tdsData?.contractor_count || 0} contractor{tdsData?.contractor_count !== 1 ? 's' : ''}
              </span>
            </div>

            {(tdsData?.contractors || []).length === 0 ? (
              <div style={{ textAlign: 'center', padding: '48px' }}>
                <p style={{ fontSize: '16px', fontFamily: 'Syne', fontWeight: '700', color: 'var(--text)', marginBottom: '6px' }}>
                  No TDS records yet
                </p>
                <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                  TDS data will appear when milestone payments are released.
                </p>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--surface)' }}>
                      {['CONTRACTOR', 'PAN / TYPE', 'PAYMENTS', 'GROSS PAID', 'TDS RATE', 'TDS AMOUNT', 'FORM 16A'].map((header) => (
                        <th
                          key={header}
                          style={{
                            padding: '12px 16px',
                            fontSize: '10px',
                            color: 'var(--text-muted)',
                            textTransform: 'uppercase',
                            letterSpacing: '0.5px',
                            fontWeight: '600',
                            textAlign: 'left',
                            borderBottom: '1px solid var(--border)',
                          }}
                        >
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(tdsData?.contractors || []).map((contractor, index) => (
                      <tr
                        key={contractor.contractor_id}
                        style={{
                          background: index % 2 === 0 ? 'var(--card)' : 'rgba(255,255,255,0.015)',
                          borderBottom: '1px solid var(--border)',
                        }}
                      >
                        <td style={{ padding: '14px 16px' }}>
                          <p style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text)', margin: '0 0 2px' }}>
                            {contractor.contractor_name}
                          </p>
                        </td>
                        <td style={{ padding: '14px 16px' }}>
                          {contractor.pan_number ? (
                            <div>
                              <p style={{ fontSize: '12px', fontFamily: 'monospace', color: 'var(--text)', margin: '0 0 2px' }}>
                                {contractor.pan_number}
                              </p>
                              <span style={{ fontSize: '10px', color: contractor.pan_verified ? '#22C55E' : '#F97316' }}>
                                {contractor.pan_verified ? 'Verified' : 'Unverified'}
                              </span>
                            </div>
                          ) : (
                            <span style={{ fontSize: '12px', color: '#EF4444', fontWeight: '600' }}>No PAN</span>
                          )}
                          <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: '2px 0 0', textTransform: 'capitalize' }}>
                            {contractor.contractor_type}
                          </p>
                        </td>
                        <td style={{ padding: '14px 16px', fontSize: '13px', color: 'var(--text)' }}>{contractor.payment_count}</td>
                        <td style={{ padding: '14px 16px', fontSize: '14px', color: 'var(--text)', fontWeight: '500' }}>
                          {formatINR(contractor.total_gross)}
                        </td>
                        <td style={{ padding: '14px 16px' }}>
                          <span
                            style={{
                              fontSize: '12px',
                              padding: '4px 10px',
                              borderRadius: '20px',
                              fontWeight: '700',
                              background:
                                contractor.tds_rate === 20
                                  ? 'rgba(239,68,68,0.12)'
                                  : contractor.tds_rate === 2
                                    ? 'rgba(59,130,246,0.12)'
                                    : 'rgba(34,197,94,0.12)',
                              color:
                                contractor.tds_rate === 20
                                  ? '#EF4444'
                                  : contractor.tds_rate === 2
                                    ? '#3B82F6'
                                    : '#22C55E',
                            }}
                          >
                            {contractor.tds_rate}%
                          </span>
                        </td>
                        <td style={{ padding: '14px 16px', fontSize: '15px', color: 'var(--primary)', fontWeight: '700' }}>
                          {formatINR(contractor.total_tds)}
                        </td>
                        <td style={{ padding: '14px 16px' }}>
                          {contractor.form_16a_status === 'generated' || contractor.form_16a_status === 'sent' ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              <span style={{ fontSize: '11px', color: '#22C55E', fontWeight: '600' }}>
                                Generated
                              </span>
                              <button
                                onClick={() => toast('Coming soon')}
                                style={{
                                  fontSize: '11px',
                                  padding: '3px 8px',
                                  background: 'transparent',
                                  border: '1px solid var(--border)',
                                  color: 'var(--text-muted)',
                                  borderRadius: '5px',
                                  cursor: 'pointer',
                                }}
                              >
                                Download
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => generateForm16A(contractor.contractor_id, contractor.contractor_name)}
                              disabled={generatingId === contractor.contractor_id}
                              style={{
                                fontSize: '12px',
                                padding: '6px 12px',
                                background:
                                  generatingId === contractor.contractor_id
                                    ? 'var(--surface)'
                                    : 'var(--primary)',
                                color: generatingId === contractor.contractor_id ? 'var(--text-muted)' : '#000',
                                border: 'none',
                                borderRadius: '6px',
                                cursor:
                                  generatingId === contractor.contractor_id ? 'not-allowed' : 'pointer',
                                fontWeight: '600',
                              }}
                            >
                              {generatingId === contractor.contractor_id ? 'Generating...' : 'Generate'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div
            style={{
              background: 'rgba(59,130,246,0.06)',
              border: '1px solid rgba(59,130,246,0.2)',
              borderRadius: '10px',
              padding: '16px',
              marginTop: '24px',
            }}
          >
            <p style={{ fontSize: '13px', color: 'var(--text)', margin: 0, lineHeight: 1.8 }}>
              <strong>TDS Compliance Notes:</strong> Droits deducts TDS under <strong>Section 194C</strong>.
              Deposit collected TDS to IT Dept by the <strong>7th of the following month</strong> after each quarter ends (except Q4: due 30th April).
              File <strong>Form 26Q</strong> quarterly with TDS returns. Issue <strong>Form 16A</strong> to each contractor within 15 days of filing.
              Contractors with no PAN are charged 20% TDS - encourage them to add PAN to reduce this rate to 1-2%.
            </p>
          </div>
        </>
      )}

      {depositModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.7)',
            zIndex: 50,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
          }}
        >
          <div
            style={{
              background: 'var(--card)',
              border: '1px solid var(--border)',
              borderRadius: '14px',
              padding: '28px',
              width: '100%',
              maxWidth: '460px',
            }}
          >
            <h3 style={{ fontFamily: 'Syne', fontSize: '18px', fontWeight: '700', color: 'var(--text)', margin: '0 0 6px' }}>
              Mark {depositModal.label} TDS as Deposited
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 20px' }}>
              Total TDS to deposit: <strong style={{ color: 'var(--primary)' }}>{formatINR(depositModal.tds_amount)}</strong>
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label
                  style={{
                    fontSize: '13px',
                    color: 'var(--text)',
                    fontWeight: '600',
                    display: 'block',
                    marginBottom: '6px',
                  }}
                >
                  Deposit Date *
                </label>
                <input
                  type="date"
                  value={depositForm.deposit_date}
                  onChange={(event) =>
                    setDepositForm((form) => ({ ...form, deposit_date: event.target.value }))
                  }
                  style={{
                    width: '100%',
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    color: 'var(--text)',
                    borderRadius: '8px',
                    padding: '10px 14px',
                    fontSize: '14px',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    fontSize: '13px',
                    color: 'var(--text)',
                    fontWeight: '600',
                    display: 'block',
                    marginBottom: '6px',
                  }}
                >
                  Challan / BSR Number *
                </label>
                <input
                  type="text"
                  value={depositForm.challan_number}
                  placeholder="e.g. 0521234000150"
                  onChange={(event) =>
                    setDepositForm((form) => ({ ...form, challan_number: event.target.value }))
                  }
                  style={{
                    width: '100%',
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    color: 'var(--text)',
                    borderRadius: '8px',
                    padding: '10px 14px',
                    fontSize: '14px',
                    boxSizing: 'border-box',
                  }}
                />
                <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: '4px 0 0' }}>
                  The challan reference number from the tax payment receipt
                </p>
              </div>
              <div>
                <label
                  style={{
                    fontSize: '13px',
                    color: 'var(--text)',
                    fontWeight: '600',
                    display: 'block',
                    marginBottom: '6px',
                  }}
                >
                  Notes (optional)
                </label>
                <input
                  type="text"
                  value={depositForm.notes}
                  placeholder="Any additional notes..."
                  onChange={(event) => setDepositForm((form) => ({ ...form, notes: event.target.value }))}
                  style={{
                    width: '100%',
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    color: 'var(--text)',
                    borderRadius: '8px',
                    padding: '10px 14px',
                    fontSize: '14px',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>
            <div style={{ display: 'flex', gap: '10px', marginTop: '22px' }}>
              <button
                onClick={() => setDepositModal(null)}
                style={{
                  flex: 1,
                  padding: '11px',
                  background: 'transparent',
                  border: '1px solid var(--border)',
                  color: 'var(--text-muted)',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontSize: '14px',
                }}
              >
                Cancel
              </button>
              <button
                onClick={markDeposited}
                disabled={submitting}
                style={{
                  flex: 2,
                  padding: '11px',
                  background: submitting ? 'var(--surface)' : 'var(--primary)',
                  color: submitting ? 'var(--text-muted)' : '#000',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  fontSize: '14px',
                  fontWeight: '700',
                }}
              >
                {submitting ? 'Saving...' : 'Confirm Deposited'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
