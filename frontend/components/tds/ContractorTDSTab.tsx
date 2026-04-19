'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import toast from 'react-hot-toast'
import { useUser } from '@clerk/nextjs'
import api, { authHeaders } from '@/lib/axios'
import { abbreviateAmount } from '@/lib/format'

interface ContractorQuarterSummary {
  quarter: number
  label: string
  tds_deducted: number
  gross_received: number
  payment_count: number
}

interface ContractorDeductorSummary {
  builder_id: string
  builder_name: string
  total_gross: number
  total_tds: number
  total_net: number
  payment_count: number
}

interface ContractorSummaryResponse {
  financial_year: string
  pan_number: string | null
  pan_verified: boolean
  tds_rate: number
  total_gross: number
  total_tds_deducted: number
  total_net_received: number
  payment_count: number
  deductors: ContractorDeductorSummary[]
  quarterly_breakdown: ContractorQuarterSummary[]
}

interface ContractorTransaction {
  id: string
  date: string
  project_title: string
  project_city: string
  builder_name: string
  gross_amount: number
  tds_deducted: number
  net_received: number
}

interface ContractorTransactionsResponse {
  transactions: ContractorTransaction[]
  total: number
  page: number
  total_pages: number
}

const formatINR = (value: number) => abbreviateAmount(Number(value || 0))

export function ContractorTDSTab() {
  const { user, isLoaded } = useUser()
  const [data, setData] = useState<ContractorSummaryResponse | null>(null)
  const [txns, setTxns] = useState<ContractorTransaction[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedFY, setSelectedFY] = useState('')
  const [txnPage, setTxnPage] = useState(1)
  const [txnTotal, setTxnTotal] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const now = new Date()
    const month = now.getMonth()
    const year = now.getFullYear()
    const fyStart = month >= 3 ? year : year - 1
    setSelectedFY(`${fyStart}-${String(fyStart + 1).slice(-2)}`)
  }, [])

  const fetchAll = useCallback(async () => {
    if (!selectedFY || !isLoaded || !user?.id) return

    setLoading(true)
    try {
      const [summaryRes, txnRes] = await Promise.all([
        api.get<ContractorSummaryResponse>(`/api/tds/contractor/summary?fy=${selectedFY}`, {
          headers: authHeaders(user.id),
        }),
        api.get<ContractorTransactionsResponse>(
          `/api/tds/contractor/transactions?fy=${selectedFY}&page=${txnPage}&limit=10`,
          {
            headers: authHeaders(user.id),
          },
        ),
      ])
      setData(summaryRes.data)
      setTxns(txnRes.data.transactions || [])
      setTxnTotal(txnRes.data.total || 0)
    } catch {
      toast.error('Failed to load TDS data')
    } finally {
      setLoading(false)
    }
  }, [isLoaded, selectedFY, txnPage, user?.id])

  useEffect(() => {
    if (!selectedFY) return
    void fetchAll()
  }, [selectedFY, fetchAll])

  useEffect(() => {
    setTxnPage(1)
  }, [selectedFY])

  useEffect(() => {
    if (!data || loading) return

    const ctx = gsap.context(() => {
      gsap.from('.ctds-card', {
        y: 20,
        opacity: 0,
        stagger: 0.08,
        duration: 0.4,
        ease: 'back.out(1.4)',
      })
    }, containerRef)

    return () => ctx.revert()
  }, [data, loading])

  if (loading) {
    return (
      <div style={{ padding: '24px' }}>
        {[1, 2].map((item) => (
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
    )
  }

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

  const totalPages = Math.max(1, Math.ceil(txnTotal / 10))

  return (
    <div ref={containerRef} style={{ padding: '4px 0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', gap: '10px', flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ fontFamily: 'Syne', fontSize: '18px', fontWeight: '700', color: 'var(--text)', margin: 0 }}>
            TDS and Tax Records
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '4px 0 0' }}>
            Track TDS deducted from your payments (Section 194C)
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
            padding: '8px 14px',
            fontSize: '14px',
            cursor: 'pointer',
          }}
        >
          {fyOptions.map((fy) => (
            <option key={fy} value={fy}>
              FY {fy}
            </option>
          ))}
        </select>
      </div>

      {!tdsData?.pan_number && (
        <div
          style={{
            background: 'rgba(239,68,68,0.1)',
            border: '1px solid rgba(239,68,68,0.3)',
            borderRadius: '10px',
            padding: '14px 16px',
            marginBottom: '20px',
          }}
        >
          <p style={{ fontSize: '13px', color: '#EF4444', margin: 0, lineHeight: 1.6 }}>
            <strong>No PAN on file:</strong> TDS is being deducted at 20% (maximum rate) instead of 1%.
            Add your PAN in Profile to KYC to save {formatINR(Math.round((tdsData?.total_tds_deducted || 0) * 0.95))} in unnecessary deductions this year.
            <a href="/contractor/profile" style={{ color: 'var(--primary)', marginLeft: '8px', fontWeight: '600' }}>
              Add PAN Now
            </a>
          </p>
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))',
          gap: '14px',
          marginBottom: '24px',
        }}
      >
        {[
          {
            label: 'TOTAL TDS DEDUCTED',
            value: formatINR(tdsData?.total_tds_deducted || 0),
            color: '#EF4444',
            sub: 'Claimable in your ITR',
          },
          {
            label: 'GROSS AMOUNT EARNED',
            value: formatINR(tdsData?.total_gross || 0),
            color: 'var(--text)',
            sub: `${tdsData?.payment_count || 0} payments`,
          },
          {
            label: 'NET AMOUNT RECEIVED',
            value: formatINR(tdsData?.total_net_received || 0),
            color: '#22C55E',
            sub: 'After TDS + platform fees',
          },
          {
            label: 'YOUR TDS RATE',
            value: `${tdsData?.tds_rate || 1}%`,
            color: tdsData?.tds_rate === 20 ? '#EF4444' : 'var(--primary)',
            sub: tdsData?.pan_verified ? 'PAN Verified' : 'No PAN on file',
          },
        ].map((card, index) => (
          <div
            key={index}
            className="ctds-card"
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
            <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: 0 }}>{card.sub}</p>
          </div>
        ))}
      </div>

      <div
        style={{
          background: 'rgba(34,197,94,0.08)',
          border: '1px solid rgba(34,197,94,0.25)',
          borderRadius: '10px',
          padding: '16px',
          marginBottom: '24px',
        }}
      >
        <p style={{ fontSize: '13px', color: 'var(--text)', margin: 0, lineHeight: 1.8 }}>
          <strong>How to claim TDS in your ITR:</strong> The {formatINR(tdsData?.total_tds_deducted || 0)} deducted by Droits appears in your <strong>Form 26AS</strong>.
          When you file your ITR, this amount is credited against your tax liability.
          Download your <strong>Form 16A</strong> certificates below as supporting documents.
        </p>
      </div>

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
          Quarterly TDS Summary - FY {selectedFY}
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
                  fontSize: '18px',
                  fontWeight: '700',
                  color: quarter.tds_deducted > 0 ? '#EF4444' : 'var(--text-muted)',
                  margin: '0 0 4px',
                }}
              >
                {formatINR(quarter.tds_deducted)}
              </p>
              <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: '0 0 4px' }}>TDS deducted</p>
              <p style={{ fontSize: '12px', color: '#22C55E', margin: 0 }}>{formatINR(quarter.gross_received)} gross</p>
            </div>
          ))}
        </div>
      </div>

      {(tdsData?.deductors || []).length > 0 && (
        <div
          style={{
            background: 'var(--card)',
            border: '1px solid var(--border)',
            borderRadius: '10px',
            padding: '20px',
            marginBottom: '24px',
          }}
        >
          <h4 style={{ fontFamily: 'Syne', fontSize: '15px', fontWeight: '700', color: 'var(--text)', margin: '0 0 14px' }}>
            TDS by Builder (Deductor)
          </h4>
          {(tdsData?.deductors || []).map((builder, index) => (
            <div
              key={builder.builder_id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 14px',
                background: index % 2 === 0 ? 'var(--surface)' : 'transparent',
                borderRadius: '8px',
                marginBottom: '6px',
              }}
            >
              <div>
                <p style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text)', margin: '0 0 2px' }}>
                  {builder.builder_name}
                </p>
                <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: 0 }}>
                  {builder.payment_count} payment{builder.payment_count !== 1 ? 's' : ''}
                </p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <p style={{ fontSize: '14px', color: 'var(--text)', margin: '0 0 2px' }}>
                  Gross: {formatINR(builder.total_gross)}
                </p>
                <p style={{ fontSize: '13px', color: '#EF4444', fontWeight: '600', margin: 0 }}>
                  TDS: {formatINR(builder.total_tds)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', gap: '8px', flexWrap: 'wrap' }}>
          <h4 style={{ fontFamily: 'Syne', fontSize: '15px', fontWeight: '700', color: 'var(--text)', margin: 0 }}>
            Transaction Details ({txnTotal} records)
          </h4>
          <button
            onClick={() => toast('Coming soon')}
            style={{
              fontSize: '12px',
              padding: '6px 12px',
              background: 'transparent',
              border: '1px solid var(--border)',
              color: 'var(--text-muted)',
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            Download CSV
          </button>
        </div>

        {txns.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '32px',
              background: 'var(--card)',
              borderRadius: '10px',
              border: '1px solid var(--border)',
            }}
          >
            <p style={{ fontSize: '14px', color: 'var(--text-muted)', margin: 0 }}>
              No transactions found for FY {selectedFY}
            </p>
          </div>
        ) : (
          <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '10px', overflow: 'hidden' }}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'var(--surface)' }}>
                    {['DATE', 'PROJECT', 'BUILDER', 'GROSS', 'TDS DEDUCTED', 'NET RECEIVED'].map((header) => (
                      <th
                        key={header}
                        style={{
                          padding: '11px 14px',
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
                  {txns.map((txn, index) => (
                    <tr
                      key={txn.id}
                      style={{
                        background: index % 2 === 0 ? 'var(--card)' : 'rgba(255,255,255,0.015)',
                        borderBottom: '1px solid var(--border)',
                      }}
                    >
                      <td style={{ padding: '12px 14px', fontSize: '13px', color: 'var(--text)' }}>
                        {new Date(txn.date).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: '2-digit',
                        })}
                      </td>
                      <td
                        style={{
                          padding: '12px 14px',
                          fontSize: '13px',
                          color: 'var(--text)',
                          maxWidth: '140px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {txn.project_title}
                      </td>
                      <td style={{ padding: '12px 14px', fontSize: '13px', color: 'var(--text-muted)' }}>
                        {txn.builder_name}
                      </td>
                      <td style={{ padding: '12px 14px', fontSize: '13px', color: 'var(--text)', fontWeight: '500' }}>
                        {formatINR(txn.gross_amount)}
                      </td>
                      <td style={{ padding: '12px 14px', fontSize: '13px', color: '#EF4444', fontWeight: '600' }}>
                        {formatINR(txn.tds_deducted)}
                      </td>
                      <td style={{ padding: '12px 14px', fontSize: '13px', color: '#22C55E', fontWeight: '600' }}>
                        {formatINR(txn.net_received)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {txnTotal > 10 && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '14px',
                  borderTop: '1px solid var(--border)',
                }}
              >
                <button
                  onClick={() => setTxnPage((page) => Math.max(1, page - 1))}
                  disabled={txnPage === 1}
                  style={{
                    padding: '6px 14px',
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    color: txnPage === 1 ? 'var(--text-muted)' : 'var(--text)',
                    borderRadius: '6px',
                    cursor: txnPage === 1 ? 'not-allowed' : 'pointer',
                    fontSize: '13px',
                  }}
                >
                  Prev
                </button>
                <span style={{ padding: '6px 14px', fontSize: '13px', color: 'var(--text-muted)' }}>
                  Page {txnPage} of {totalPages}
                </span>
                <button
                  onClick={() => setTxnPage((page) => page + 1)}
                  disabled={txnPage >= totalPages}
                  style={{
                    padding: '6px 14px',
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    color: txnPage >= totalPages ? 'var(--text-muted)' : 'var(--text)',
                    borderRadius: '6px',
                    cursor: txnPage >= totalPages ? 'not-allowed' : 'pointer',
                    fontSize: '13px',
                  }}
                >
                  Next
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
