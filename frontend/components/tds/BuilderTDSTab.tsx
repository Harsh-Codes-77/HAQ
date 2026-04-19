'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import toast from 'react-hot-toast'
import { useUser } from '@clerk/nextjs'
import api, { authHeaders } from '@/lib/axios'
import { abbreviateAmount } from '@/lib/format'

interface BuilderTDSTabProps {
  projectIds?: string[]
}

interface BuilderTdsTransaction {
  id: string
  date: string
  project_title: string
  gross: number
  tds: number
  net: number
}

interface BuilderContractorSummary {
  contractor_id: string
  contractor_name: string
  pan_number: string | null
  pan_verified: boolean
  gst_number: string | null
  contractor_type: 'individual' | 'huf' | 'company' | 'firm' | string
  total_gross: number
  total_tds: number
  total_net: number
  payment_count: number
  tds_rate: number
  transactions: BuilderTdsTransaction[]
}

interface BuilderQuarterSummary {
  quarter: number
  label: string
  tds_amount: number
  gross_amount: number
  payment_count: number
}

interface BuilderTdsApiResponse {
  financial_year: string
  available_financial_years: string[]
  total_tds_deducted: number
  total_gross_paid: number
  total_net_paid: number
  contractor_count: number
  total_payments: number
  contractors: BuilderContractorSummary[]
  quarterly_breakdown: BuilderQuarterSummary[]
}

const formatINR = (value: number) => abbreviateAmount(Number(value || 0))

const getErrorMessage = (error: unknown, fallback: string) => {
  if (typeof error === 'object' && error && 'response' in error) {
    const maybeResponse = (error as { response?: { data?: { error?: string } } }).response
    if (maybeResponse?.data?.error) return maybeResponse.data.error
  }
  return fallback
}

export function BuilderTDSTab({}: BuilderTDSTabProps) {
  const { user, isLoaded } = useUser()
  const [data, setData] = useState<BuilderTdsApiResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedFY, setSelectedFY] = useState('')
  const [expandedContractor, setExpandedContractor] = useState<string | null>(null)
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
      const response = await api.get<BuilderTdsApiResponse>(`/api/tds/builder/summary?fy=${selectedFY}`, {
        headers: authHeaders(user.id),
      })
      setData(response.data)
    } catch (error) {
      try {
        const legacy = await api.get<{
          contractors: Array<{
            contractor_id: string
            contractor_name: string
            pan_verified: boolean
            total_paid: number
            tds_deducted: number
            payment_count: number
          }>
          total_tds: number
          total_payments: number
          fy: string
        }>(`/payments/tds-summary?fy=${selectedFY}`, {
          headers: authHeaders(user.id),
        })

        const legacyContractors: BuilderContractorSummary[] = (legacy.data.contractors || []).map((contractor) => {
          const gross = Number(contractor.total_paid || 0)
          const tds = Number(contractor.tds_deducted || 0)
          const net = gross - tds
          const rate = contractor.pan_verified ? 1 : 20

          return {
            contractor_id: contractor.contractor_id,
            contractor_name: contractor.contractor_name,
            pan_number: null,
            pan_verified: Boolean(contractor.pan_verified),
            gst_number: null,
            contractor_type: 'individual',
            total_gross: gross,
            total_tds: tds,
            total_net: net,
            payment_count: Number(contractor.payment_count || 0),
            tds_rate: rate,
            transactions: [],
          }
        })

        const totalGross = legacyContractors.reduce((sum, contractor) => sum + contractor.total_gross, 0)
        const totalNet = legacyContractors.reduce((sum, contractor) => sum + contractor.total_net, 0)

        setData({
          financial_year: legacy.data.fy || selectedFY,
          available_financial_years: [selectedFY],
          total_tds_deducted: Math.round(Number(legacy.data.total_tds || 0)),
          total_gross_paid: Math.round(totalGross),
          total_net_paid: Math.round(totalNet),
          contractor_count: legacyContractors.length,
          total_payments: Math.round(Number(legacy.data.total_payments || 0)),
          contractors: legacyContractors,
          quarterly_breakdown: [1, 2, 3, 4].map((quarter) => ({
            quarter,
            label: ['', 'Q1 (Apr-Jun)', 'Q2 (Jul-Sep)', 'Q3 (Oct-Dec)', 'Q4 (Jan-Mar)'][quarter] || `Q${quarter}`,
            tds_amount: 0,
            gross_amount: 0,
            payment_count: 0,
          })),
        })
      } catch {
        toast.error(getErrorMessage(error, 'Failed to load TDS data'))
      }
    } finally {
      setLoading(false)
    }
  }, [isLoaded, selectedFY, user?.id])

  useEffect(() => {
    if (!selectedFY) return
    void fetchTDS()
  }, [selectedFY, fetchTDS])

  useEffect(() => {
    if (!data || loading) return

    const ctx = gsap.context(() => {
      gsap.from('.tds-stat-card', {
        y: 20,
        opacity: 0,
        stagger: 0.08,
        duration: 0.4,
        ease: 'back.out(1.4)',
      })
      gsap.from('.tds-contractor-row', {
        x: -12,
        opacity: 0,
        stagger: 0.06,
        duration: 0.35,
        delay: 0.2,
      })
    }, containerRef)

    return () => ctx.revert()
  }, [data, loading])

  if (loading) {
    return (
      <div style={{ padding: '24px' }}>
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            style={{
              height: '72px',
              borderRadius: '10px',
              background: 'var(--border)',
              marginBottom: '12px',
              animation: 'skeleton-pulse 1.5s ease-in-out infinite',
            }}
          />
        ))}
      </div>
    )
  }

  const tdsData = data
  const availableFYs = tdsData?.available_financial_years || [selectedFY]

  const downloadFile = (fileName: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = fileName
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  }

  const downloadContractorForm16A = (contractor: BuilderContractorSummary) => {
    const content = [
      'FORM 16A SUMMARY (Builder Copy)',
      `Financial Year: ${selectedFY}`,
      `Contractor: ${contractor.contractor_name}`,
      `PAN: ${contractor.pan_number || 'Not provided'}`,
      `Contractor Type: ${contractor.contractor_type}`,
      `TDS Rate: ${contractor.tds_rate}%`,
      `Gross Paid: ${formatINR(contractor.total_gross)}`,
      `TDS Deducted: ${formatINR(contractor.total_tds)}`,
      `Net Paid: ${formatINR(contractor.total_net)}`,
      `Payment Count: ${contractor.payment_count}`,
      '',
      'Generated by DROITS Builder Dashboard',
    ].join('\n')

    const safeName = contractor.contractor_name
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .toLowerCase()

    downloadFile(`form16a-${safeName || contractor.contractor_id}-${selectedFY}.txt`, content)
  }

  const downloadAllForm16A = () => {
    if (!tdsData?.contractors?.length) {
      toast.error('No contractor records available for download')
      return
    }

    const content = [
      'FORM 16A SUMMARY (All Contractors)',
      `Financial Year: ${selectedFY}`,
      '',
      ...tdsData.contractors.map((contractor) => [
        `Contractor: ${contractor.contractor_name}`,
        `PAN: ${contractor.pan_number || 'Not provided'}`,
        `TDS Rate: ${contractor.tds_rate}%`,
        `Gross: ${formatINR(contractor.total_gross)}`,
        `TDS: ${formatINR(contractor.total_tds)}`,
        `Net: ${formatINR(contractor.total_net)}`,
        `Payments: ${contractor.payment_count}`,
        '---',
      ].join('\n')),
    ].join('\n')

    downloadFile(`form16a-all-contractors-${selectedFY}.txt`, content)
  }

  return (
    <div ref={containerRef} style={{ padding: '4px 0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', gap: '10px', flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ fontFamily: 'Syne', fontSize: '18px', fontWeight: '700', color: 'var(--text)', margin: 0 }}>
            TDS Records
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '4px 0 0' }}>
            Tax Deducted at Source under Section 194C, Income Tax Act 1961
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            value={selectedFY}
            onChange={(event) => setSelectedFY(event.target.value)}
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              color: 'var(--text)',
              borderRadius: '8px',
              padding: '8px 14px',
              fontSize: '14px',
              cursor: 'pointer',
            }}
          >
            {availableFYs.map((fy) => (
              <option key={fy} value={fy}>
                FY {fy}
              </option>
            ))}
          </select>
          <button
            onClick={downloadAllForm16A}
            style={{
              background: 'transparent',
              border: '1px solid var(--border)',
              color: 'var(--text-muted)',
              borderRadius: '8px',
              padding: '8px 14px',
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            Download All Form 16A
          </button>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '14px',
          marginBottom: '24px',
        }}
      >
        {[
          {
            label: 'TOTAL TDS DEDUCTED',
            value: formatINR(tdsData?.total_tds_deducted || 0),
            color: 'var(--primary)',
            sub: `FY ${selectedFY}`,
          },
          {
            label: 'GROSS PAID TO CONTRACTORS',
            value: formatINR(tdsData?.total_gross_paid || 0),
            color: 'var(--text)',
            sub: `${tdsData?.total_payments || 0} payments`,
          },
          {
            label: 'NET PAID TO CONTRACTORS',
            value: formatINR(tdsData?.total_net_paid || 0),
            color: '#22C55E',
            sub: 'After TDS + fees',
          },
          {
            label: 'CONTRACTORS (DEDUCTEES)',
            value: String(tdsData?.contractor_count || 0),
            color: 'var(--text)',
            sub: 'This financial year',
          },
        ].map((card, index) => (
          <div
            key={index}
            className="tds-stat-card"
            style={{
              background: 'var(--card)',
              border: '1px solid var(--border)',
              borderRadius: '10px',
              padding: '16px',
              borderLeft: `3px solid ${card.color}`,
            }}
          >
            <p
              style={{
                fontSize: '10px',
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                margin: '0 0 6px',
              }}
            >
              {card.label}
            </p>
            <p style={{ fontFamily: 'Syne', fontSize: '22px', fontWeight: '700', color: card.color, margin: '0 0 4px' }}>
              {card.value}
            </p>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0 }}>{card.sub}</p>
          </div>
        ))}
      </div>

      {(tdsData?.quarterly_breakdown || []).some((quarter) => quarter.tds_amount > 0) && (
        <div
          style={{
            background: 'var(--card)',
            border: '1px solid var(--border)',
            borderRadius: '10px',
            padding: '20px',
            marginBottom: '24px',
          }}
        >
          <h4 style={{ fontFamily: 'Syne', fontSize: '15px', fontWeight: '700', color: 'var(--text)', margin: '0 0 16px' }}>
            Quarterly Breakdown - FY {selectedFY}
          </h4>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(120px, 1fr))', gap: '12px' }}>
            {(tdsData?.quarterly_breakdown || []).map((quarter) => (
              <div
                key={quarter.quarter}
                style={{
                  background: 'var(--surface)',
                  borderRadius: '8px',
                  padding: '14px',
                  border: '1px solid var(--border)',
                  textAlign: 'center',
                }}
              >
                <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: '0 0 6px' }}>{quarter.label}</p>
                <p
                  style={{
                    fontFamily: 'Syne',
                    fontSize: '17px',
                    fontWeight: '700',
                    color: quarter.tds_amount > 0 ? 'var(--primary)' : 'var(--text-muted)',
                    margin: '0 0 4px',
                  }}
                >
                  {formatINR(quarter.tds_amount)}
                </p>
                <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: 0 }}>
                  {quarter.payment_count} payment{quarter.payment_count !== 1 ? 's' : ''}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div
        style={{
          background: 'rgba(59,130,246,0.08)',
          border: '1px solid rgba(59,130,246,0.25)',
          borderRadius: '10px',
          padding: '16px',
          marginBottom: '24px',
        }}
      >
        <p style={{ fontSize: '13px', color: 'var(--text)', margin: 0, lineHeight: 1.7 }}>
          <strong>About TDS on Droits:</strong> Droits automatically deducts TDS under Section 194C on every milestone payment.
          Rate is <strong>1%</strong> for individual contractors with PAN, <strong>2%</strong> for companies, and <strong>20%</strong> if no PAN is provided.
          Droits deposits collected TDS to the Income Tax Department on your behalf each quarter.
          Each contractor receives Form 16A for their ITR filing.
        </p>
      </div>

      {(tdsData?.contractors || []).length === 0 ? (
        <div style={{ textAlign: 'center', padding: '48px 24px' }}>
          <p style={{ fontFamily: 'Syne', fontSize: '17px', color: 'var(--text)', fontWeight: '700', marginBottom: '6px' }}>
            No TDS records for FY {selectedFY}
          </p>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
            TDS records will appear here once milestone payments are released to contractors.
          </p>
        </div>
      ) : (
        <div>
          <h4 style={{ fontFamily: 'Syne', fontSize: '15px', fontWeight: '700', color: 'var(--text)', margin: '0 0 14px' }}>
            TDS by Contractor - FY {selectedFY}
          </h4>
          <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '10px', overflow: 'hidden' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr 1fr',
                background: 'var(--surface)',
                padding: '12px 16px',
                borderBottom: '1px solid var(--border)',
              }}
            >
              {['CONTRACTOR', 'TYPE / RATE', 'TOTAL PAID', 'TDS DEDUCTED', 'PAN STATUS', 'FORM 16A'].map((header) => (
                <span
                  key={header}
                  style={{
                    fontSize: '10px',
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    fontWeight: '600',
                  }}
                >
                  {header}
                </span>
              ))}
            </div>

            {(tdsData?.contractors || []).map((contractor, index) => (
              <div key={contractor.contractor_id}>
                <div
                  className="tds-contractor-row"
                  onClick={() => {
                    setExpandedContractor(
                      expandedContractor === contractor.contractor_id ? null : contractor.contractor_id,
                    )
                  }}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr 1fr',
                    padding: '14px 16px',
                    borderBottom: '1px solid var(--border)',
                    background: index % 2 === 0 ? 'var(--card)' : 'rgba(255,255,255,0.02)',
                    cursor: 'pointer',
                    transition: 'background 0.15s',
                  }}
                  onMouseEnter={(event) => {
                    event.currentTarget.style.background = 'var(--surface)'
                  }}
                  onMouseLeave={(event) => {
                    event.currentTarget.style.background =
                      index % 2 === 0 ? 'var(--card)' : 'rgba(255,255,255,0.02)'
                  }}
                >
                  <div>
                    <p style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text)', margin: '0 0 2px' }}>
                      {contractor.contractor_name}
                    </p>
                    <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: 0 }}>
                      {contractor.payment_count} payment{contractor.payment_count !== 1 ? 's' : ''}
                    </p>
                  </div>
                  <div>
                    <span
                      style={{
                        fontSize: '11px',
                        padding: '3px 8px',
                        borderRadius: '20px',
                        background:
                          contractor.contractor_type === 'company'
                            ? 'rgba(59,130,246,0.12)'
                            : 'rgba(245,166,35,0.12)',
                        color:
                          contractor.contractor_type === 'company' ? '#3B82F6' : 'var(--primary)',
                        border: `1px solid ${
                          contractor.contractor_type === 'company'
                            ? 'rgba(59,130,246,0.3)'
                            : 'rgba(245,166,35,0.3)'
                        }`,
                      }}
                    >
                      {contractor.contractor_type === 'company' ? 'Company' : 'Individual'} - {contractor.tds_rate}%
                    </span>
                  </div>
                  <p style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text)', margin: 0 }}>
                    {formatINR(contractor.total_gross)}
                  </p>
                  <p style={{ fontSize: '15px', fontWeight: '700', color: 'var(--primary)', margin: 0 }}>
                    {formatINR(contractor.total_tds)}
                  </p>
                  <div>
                    {contractor.pan_verified ? (
                      <span style={{ fontSize: '11px', color: '#22C55E' }}>PAN Verified</span>
                    ) : contractor.pan_number ? (
                      <span style={{ fontSize: '11px', color: '#F97316' }}>PAN Unverified</span>
                    ) : (
                      <span style={{ fontSize: '11px', color: '#EF4444' }}>No PAN (20%)</span>
                    )}
                  </div>
                  <div>
                    <button
                      onClick={(event) => {
                        event.stopPropagation()
                        downloadContractorForm16A(contractor)
                      }}
                      style={{
                        fontSize: '11px',
                        padding: '4px 10px',
                        background: 'transparent',
                        border: '1px solid var(--border)',
                        color: 'var(--text-muted)',
                        borderRadius: '6px',
                        cursor: 'pointer',
                      }}
                    >
                      Form 16A
                    </button>
                  </div>
                </div>

                {expandedContractor === contractor.contractor_id && (
                  <div
                    style={{
                      background: 'rgba(0,0,0,0.15)',
                      borderBottom: '1px solid var(--border)',
                      padding: '16px 20px',
                    }}
                  >
                    <p
                      style={{
                        fontSize: '12px',
                        color: 'var(--text-muted)',
                        margin: '0 0 10px',
                        fontWeight: '600',
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px',
                      }}
                    >
                      Payment Transactions
                    </p>
                    {(contractor.transactions || []).map((txn) => (
                      <div
                        key={txn.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '8px 12px',
                          background: 'var(--surface)',
                          borderRadius: '6px',
                          marginBottom: '6px',
                        }}
                      >
                        <div>
                          <p style={{ fontSize: '13px', color: 'var(--text)', margin: '0 0 2px', fontWeight: '500' }}>
                            {txn.project_title}
                          </p>
                          <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: 0 }}>
                            {new Date(txn.date).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </p>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <p style={{ fontSize: '13px', color: 'var(--text)', margin: '0 0 2px' }}>
                            Gross: {formatINR(txn.gross)}
                          </p>
                          <p style={{ fontSize: '12px', color: 'var(--primary)', margin: 0 }}>
                            TDS: {formatINR(txn.tds)} ({contractor.tds_rate}%)
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
