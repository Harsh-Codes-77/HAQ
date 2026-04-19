import { Router, type Response } from 'express'
import { z } from 'zod'
import { supabase } from '../services/supabase.js'
import { requireAuth, type AuthedRequest } from '../middleware/auth.middleware.js'
import { syncAndGetUser } from '../services/user.service.js'

const router = Router()

const markDepositSchema = z.object({
  deposit_date: z.string().min(1, 'Deposit date is required'),
  challan_number: z.string().min(1, 'Challan number required'),
  notes: z.string().optional(),
})

function getFinancialYear(date: Date = new Date()): string {
  const month = date.getMonth()
  const year = date.getFullYear()
  if (month >= 3) {
    return `${year}-${String(year + 1).slice(-2)}`
  }
  return `${year - 1}-${String(year).slice(-2)}`
}

function getQuarter(date: Date = new Date()): number {
  const month = date.getMonth()
  if (month >= 3 && month <= 5) return 1
  if (month >= 6 && month <= 8) return 2
  if (month >= 9 && month <= 11) return 3
  return 4
}

function getQuarterDateRange(fy: string, quarter: number): { start: string; end: string } {
  const fyStart = Number.parseInt(fy.split('-')[0] || '', 10)
  switch (quarter) {
    case 1:
      return { start: `${fyStart}-04-01`, end: `${fyStart}-06-30` }
    case 2:
      return { start: `${fyStart}-07-01`, end: `${fyStart}-09-30` }
    case 3:
      return { start: `${fyStart}-10-01`, end: `${fyStart}-12-31` }
    case 4:
      return { start: `${fyStart + 1}-01-01`, end: `${fyStart + 1}-03-31` }
    default:
      return { start: `${fyStart}-04-01`, end: `${fyStart + 1}-03-31` }
  }
}

function getFYDateRange(fy: string): { start: string; end: string } {
  const fyStart = Number.parseInt(fy.split('-')[0] || '', 10)
  return { start: `${fyStart}-04-01`, end: `${fyStart + 1}-03-31` }
}

function toNum(value: unknown): number {
  const num = Number(value)
  return Number.isFinite(num) ? num : 0
}

function getAvailableFYs(baseDate: Date = new Date()): string[] {
  const currentFY = getFinancialYear(baseDate)
  const fyStart = Number.parseInt(currentFY.split('-')[0] || '', 10)
  return [
    `${fyStart}-${String(fyStart + 1).slice(-2)}`,
    `${fyStart - 1}-${String(fyStart).slice(-2)}`,
    `${fyStart - 2}-${String(fyStart - 1).slice(-2)}`,
  ]
}

router.get('/builder/summary', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { fy } = req.query as { fy?: string }
    const financialYear = fy || getFinancialYear()
    const { start, end } = getFYDateRange(financialYear)

    const { data: projects, error: projectError } = await supabase
      .from('projects')
      .select('id')
      .eq('builder_id', dbUser.id)

    if (projectError) throw projectError

    const projectIds = (projects || []).map((project: any) => project.id)

    if (projectIds.length === 0) {
      return res.json({
        financial_year: financialYear,
        available_financial_years: getAvailableFYs(),
        total_tds_deducted: 0,
        total_gross_paid: 0,
        total_net_paid: 0,
        contractor_count: 0,
        total_payments: 0,
        contractors: [],
        quarterly_breakdown: [1, 2, 3, 4].map((quarter) => ({
          quarter,
          label: ['', 'Q1 (Apr-Jun)', 'Q2 (Jul-Sep)', 'Q3 (Oct-Dec)', 'Q4 (Jan-Mar)'][quarter],
          tds_amount: 0,
          gross_amount: 0,
          payment_count: 0,
        })),
      })
    }

    const { data: transactions, error: txnError } = await supabase
      .from('transactions')
      .select(`
        id, amount, tds_amount, net_amount, platform_fee,
        created_at, project_id, milestone_id,
        contractor:users!to_user_id (
          id, full_name, pan_number, pan_verified,
          gst_number, contractor_type
        ),
        project:projects!project_id (title)
      `)
      .in('project_id', projectIds)
      .eq('type', 'milestone_release')
      .eq('status', 'completed')
      .gte('created_at', `${start}T00:00:00.000Z`)
      .lte('created_at', `${end}T23:59:59.999Z`)
      .order('created_at', { ascending: false })

    if (txnError) throw txnError

    const txns = transactions || []
    const contractorMap: Record<string, any> = {}

    for (const txn of txns as any[]) {
      const contractor = txn.contractor as any
      if (!contractor?.id) continue

      if (!contractorMap[contractor.id]) {
        contractorMap[contractor.id] = {
          contractor_id: contractor.id,
          contractor_name: contractor.full_name,
          pan_number: contractor.pan_number || null,
          pan_verified: Boolean(contractor.pan_verified),
          gst_number: contractor.gst_number || null,
          contractor_type: contractor.contractor_type || 'individual',
          total_gross: 0,
          total_tds: 0,
          total_net: 0,
          payment_count: 0,
          tds_rate: !contractor.pan_number ? 20 : (contractor.contractor_type === 'company' ? 2 : 1),
          transactions: [],
        }
      }

      contractorMap[contractor.id].total_gross += toNum(txn.amount)
      contractorMap[contractor.id].total_tds += toNum(txn.tds_amount)
      contractorMap[contractor.id].total_net += toNum(txn.net_amount)
      contractorMap[contractor.id].payment_count += 1
      contractorMap[contractor.id].transactions.push({
        id: txn.id,
        date: txn.created_at,
        project_title: (txn.project as any)?.title || 'Unknown',
        gross: toNum(txn.amount),
        tds: toNum(txn.tds_amount),
        net: toNum(txn.net_amount),
      })
    }

    const contractors = Object.values(contractorMap)
    const totalTds = contractors.reduce((sum: number, c: any) => sum + toNum(c.total_tds), 0)
    const totalGross = contractors.reduce((sum: number, c: any) => sum + toNum(c.total_gross), 0)
    const totalNet = contractors.reduce((sum: number, c: any) => sum + toNum(c.total_net), 0)

    const quarterlyBreakdown = [1, 2, 3, 4].map((quarter) => {
      const { start: qStart, end: qEnd } = getQuarterDateRange(financialYear, quarter)
      const qStartDate = new Date(`${qStart}T00:00:00.000Z`)
      const qEndDate = new Date(`${qEnd}T23:59:59.999Z`)
      const qTxns = txns.filter((txn: any) => {
        const date = new Date(txn.created_at)
        return date >= qStartDate && date <= qEndDate
      })

      return {
        quarter,
        label: ['', 'Q1 (Apr-Jun)', 'Q2 (Jul-Sep)', 'Q3 (Oct-Dec)', 'Q4 (Jan-Mar)'][quarter],
        tds_amount: qTxns.reduce((sum: number, txn: any) => sum + toNum(txn.tds_amount), 0),
        gross_amount: qTxns.reduce((sum: number, txn: any) => sum + toNum(txn.amount), 0),
        payment_count: qTxns.length,
      }
    })

    return res.json({
      financial_year: financialYear,
      available_financial_years: getAvailableFYs(),
      total_tds_deducted: Math.round(totalTds),
      total_gross_paid: Math.round(totalGross),
      total_net_paid: Math.round(totalNet),
      contractor_count: contractors.length,
      total_payments: txns.length,
      contractors,
      quarterly_breakdown: quarterlyBreakdown,
    })
  } catch (err: any) {
    console.error('GET /api/tds/builder/summary error:', err)
    return res.status(500).json({ error: err.message || 'Internal server error' })
  }
})

router.get('/contractor/summary', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { fy } = req.query as { fy?: string }
    const financialYear = fy || getFinancialYear()
    const { start, end } = getFYDateRange(financialYear)

    const [{ data: transactions, error: txnError }, { data: userProfile, error: profileError }] = await Promise.all([
      supabase
        .from('transactions')
        .select(`
          id, amount, tds_amount, net_amount, platform_fee,
          created_at, project_id,
          builder:users!from_user_id (id, full_name, company_name),
          project:projects!project_id (title)
        `)
        .eq('to_user_id', dbUser.id)
        .eq('type', 'milestone_release')
        .eq('status', 'completed')
        .gte('created_at', `${start}T00:00:00.000Z`)
        .lte('created_at', `${end}T23:59:59.999Z`)
        .order('created_at', { ascending: false }),
      supabase
        .from('users')
        .select('pan_number, pan_verified, contractor_type')
        .eq('id', dbUser.id)
        .single(),
    ])

    if (txnError) throw txnError
    if (profileError) throw profileError

    const txns = transactions || []
    const totalGross = txns.reduce((sum: number, txn: any) => sum + toNum(txn.amount), 0)
    const totalTds = txns.reduce((sum: number, txn: any) => sum + toNum(txn.tds_amount), 0)
    const totalNet = txns.reduce((sum: number, txn: any) => sum + toNum(txn.net_amount), 0)

    const builderMap: Record<string, any> = {}
    for (const txn of txns as any[]) {
      const builder = txn.builder as any
      if (!builder?.id) continue

      if (!builderMap[builder.id]) {
        builderMap[builder.id] = {
          builder_id: builder.id,
          builder_name: builder.company_name || builder.full_name,
          total_gross: 0,
          total_tds: 0,
          total_net: 0,
          payment_count: 0,
        }
      }

      builderMap[builder.id].total_gross += toNum(txn.amount)
      builderMap[builder.id].total_tds += toNum(txn.tds_amount)
      builderMap[builder.id].total_net += toNum(txn.net_amount)
      builderMap[builder.id].payment_count += 1
    }

    const tdsRate = !userProfile?.pan_number ? 20 : (userProfile.contractor_type === 'company' ? 2 : 1)

    const quarterlyBreakdown = [1, 2, 3, 4].map((quarter) => {
      const { start: qStart, end: qEnd } = getQuarterDateRange(financialYear, quarter)
      const qStartDate = new Date(`${qStart}T00:00:00.000Z`)
      const qEndDate = new Date(`${qEnd}T23:59:59.999Z`)
      const qTxns = txns.filter((txn: any) => {
        const date = new Date(txn.created_at)
        return date >= qStartDate && date <= qEndDate
      })

      return {
        quarter,
        label: ['', 'Q1 (Apr-Jun)', 'Q2 (Jul-Sep)', 'Q3 (Oct-Dec)', 'Q4 (Jan-Mar)'][quarter],
        tds_deducted: qTxns.reduce((sum: number, txn: any) => sum + toNum(txn.tds_amount), 0),
        gross_received: qTxns.reduce((sum: number, txn: any) => sum + toNum(txn.amount), 0),
        payment_count: qTxns.length,
      }
    })

    return res.json({
      financial_year: financialYear,
      pan_number: userProfile?.pan_number || null,
      pan_verified: Boolean(userProfile?.pan_verified),
      tds_rate: tdsRate,
      total_gross: Math.round(totalGross),
      total_tds_deducted: Math.round(totalTds),
      total_net_received: Math.round(totalNet),
      payment_count: txns.length,
      deductors: Object.values(builderMap),
      quarterly_breakdown: quarterlyBreakdown,
      transactions: txns.map((txn: any) => ({
        id: txn.id,
        date: txn.created_at,
        project_title: (txn.project as any)?.title || 'Unknown',
        builder_name: (txn.builder as any)?.company_name || (txn.builder as any)?.full_name || 'Unknown',
        gross: toNum(txn.amount),
        tds: toNum(txn.tds_amount),
        net: toNum(txn.net_amount),
      })),
    })
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Internal server error' })
  }
})

router.get('/admin/summary', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    if (dbUser.role !== 'admin') {
      return res.status(403).json({ error: 'Admin only' })
    }

    const { fy } = req.query as { fy?: string }
    const financialYear = fy || getFinancialYear()
    const { start, end } = getFYDateRange(financialYear)

    const { data: transactions, error: txnError } = await supabase
      .from('transactions')
      .select(`
        id, amount, tds_amount, net_amount, created_at,
        contractor:users!to_user_id (
          id, full_name, pan_number, pan_verified, contractor_type
        )
      `)
      .eq('type', 'milestone_release')
      .eq('status', 'completed')
      .gte('created_at', `${start}T00:00:00.000Z`)
      .lte('created_at', `${end}T23:59:59.999Z`)

    if (txnError) throw txnError

    const txns = transactions || []
    const totalTds = txns.reduce((sum: number, txn: any) => sum + toNum(txn.tds_amount), 0)
    const totalGross = txns.reduce((sum: number, txn: any) => sum + toNum(txn.amount), 0)

    const contractorMap: Record<string, any> = {}
    for (const txn of txns as any[]) {
      const contractor = txn.contractor as any
      if (!contractor?.id) continue

      if (!contractorMap[contractor.id]) {
        contractorMap[contractor.id] = {
          contractor_id: contractor.id,
          contractor_name: contractor.full_name,
          pan_number: contractor.pan_number || null,
          pan_verified: Boolean(contractor.pan_verified),
          contractor_type: contractor.contractor_type || 'individual',
          tds_rate: !contractor.pan_number ? 20 : (contractor.contractor_type === 'company' ? 2 : 1),
          total_gross: 0,
          total_tds: 0,
          payment_count: 0,
          form_16a_status: 'pending',
        }
      }

      contractorMap[contractor.id].total_gross += toNum(txn.amount)
      contractorMap[contractor.id].total_tds += toNum(txn.tds_amount)
      contractorMap[contractor.id].payment_count += 1
    }

    const contractorIds = Object.keys(contractorMap)
    if (contractorIds.length > 0) {
      const { data: form16aRecords, error: formError } = await supabase
        .from('form_16a_records')
        .select('contractor_id, status')
        .in('contractor_id', contractorIds)
        .eq('financial_year', financialYear)

      if (formError) throw formError

      for (const record of form16aRecords || []) {
        const row = record as any
        if (contractorMap[row.contractor_id]) {
          contractorMap[row.contractor_id].form_16a_status = row.status
        }
      }
    }

    const quarterlyData = await Promise.all([1, 2, 3, 4].map(async (quarter) => {
      const { start: qStart, end: qEnd } = getQuarterDateRange(financialYear, quarter)
      const qStartDate = new Date(`${qStart}T00:00:00.000Z`)
      const qEndDate = new Date(`${qEnd}T23:59:59.999Z`)

      const qTxns = txns.filter((txn: any) => {
        const date = new Date(txn.created_at)
        return date >= qStartDate && date <= qEndDate
      })

      const qTds = qTxns.reduce((sum: number, txn: any) => sum + toNum(txn.tds_amount), 0)

      const { data: upserted, error: upsertError } = await supabase
        .from('tds_deposits')
        .upsert(
          {
            financial_year: financialYear,
            quarter,
            quarter_label: ['', 'Q1 (Apr-Jun)', 'Q2 (Jul-Sep)', 'Q3 (Oct-Dec)', 'Q4 (Jan-Mar)'][quarter],
            total_tds_amount: Math.round(qTds),
          },
          { onConflict: 'financial_year,quarter', ignoreDuplicates: false },
        )
        .select('*')
        .single()

      if (upsertError) throw upsertError

      return {
        quarter,
        label: ['', 'Q1 (Apr-Jun)', 'Q2 (Jul-Sep)', 'Q3 (Oct-Dec)', 'Q4 (Jan-Mar)'][quarter],
        tds_amount: Math.round(qTds),
        payment_count: qTxns.length,
        status: upserted?.status || 'pending',
        deposit_date: upserted?.deposit_date || null,
        challan_number: upserted?.challan_number || null,
        deposit_id: upserted?.id || null,
      }
    }))

    return res.json({
      financial_year: financialYear,
      total_tds_collected: Math.round(totalTds),
      total_gross_processed: Math.round(totalGross),
      total_payments: txns.length,
      contractor_count: Object.keys(contractorMap).length,
      pending_form_16a: Object.values(contractorMap).filter((contractor: any) => contractor.form_16a_status === 'pending').length,
      contractors: Object.values(contractorMap),
      quarterly_breakdown: quarterlyData,
      current_quarter: getQuarter(),
    })
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Internal server error' })
  }
})

router.put('/admin/deposit/:depositId/mark', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    if (dbUser.role !== 'admin') {
      return res.status(403).json({ error: 'Admin only' })
    }

    const result = markDepositSchema.safeParse(req.body)
    if (!result.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: result.error.issues,
      })
    }

    const { depositId } = req.params

    const { data: updated, error } = await supabase
      .from('tds_deposits')
      .update({
        status: 'deposited',
        deposit_date: result.data.deposit_date,
        challan_number: result.data.challan_number,
        notes: result.data.notes || null,
        marked_by: dbUser.id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', depositId)
      .select('*')
      .single()

    if (error) throw error

    return res.json({ success: true, deposit: updated })
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Internal server error' })
  }
})

router.post('/admin/form16a/generate', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    if (dbUser.role !== 'admin') {
      return res.status(403).json({ error: 'Admin only' })
    }

    const { contractor_id, financial_year } = req.body as {
      contractor_id?: string
      financial_year?: string
    }

    if (!contractor_id || !financial_year) {
      return res.status(400).json({ error: 'contractor_id and financial_year required' })
    }

    const { start, end } = getFYDateRange(financial_year)

    const { data: txns, error: txnsError } = await supabase
      .from('transactions')
      .select('amount, tds_amount, from_user_id')
      .eq('to_user_id', contractor_id)
      .eq('type', 'milestone_release')
      .eq('status', 'completed')
      .gte('created_at', `${start}T00:00:00.000Z`)
      .lte('created_at', `${end}T23:59:59.999Z`)

    if (txnsError) throw txnsError

    if (!txns || txns.length === 0) {
      return res.status(400).json({ error: 'No payments found for this contractor in this FY' })
    }

    const { data: contractor, error: contractorError } = await supabase
      .from('users')
      .select('full_name, pan_number, contractor_type')
      .eq('id', contractor_id)
      .single()

    if (contractorError) throw contractorError

    const totalGross = txns.reduce((sum: number, txn: any) => sum + toNum(txn.amount), 0)
    const totalTds = txns.reduce((sum: number, txn: any) => sum + toNum(txn.tds_amount), 0)
    const tdsRate = !contractor?.pan_number ? 20 : (contractor?.contractor_type === 'company' ? 2 : 1)

    const builderByPaymentCount: Record<string, number> = {}
    for (const txn of txns as any[]) {
      const builderId = txn.from_user_id
      if (!builderId) continue
      builderByPaymentCount[builderId] = (builderByPaymentCount[builderId] || 0) + 1
    }

    const primaryBuilderId = Object.entries(builderByPaymentCount).sort((a, b) => b[1] - a[1])[0]?.[0] || null

    const { data: form16a, error: formError } = await supabase
      .from('form_16a_records')
      .upsert(
        {
          contractor_id,
          builder_id: primaryBuilderId,
          financial_year,
          total_gross_paid: Math.round(totalGross),
          total_tds_deducted: Math.round(totalTds),
          tds_rate: tdsRate,
          pan_number: contractor?.pan_number || null,
          status: 'generated',
          generated_at: new Date().toISOString(),
        },
        { onConflict: 'contractor_id,builder_id,financial_year' },
      )
      .select('*')
      .single()

    if (formError) throw formError

    await supabase.from('notifications').insert({
      user_id: contractor_id,
      title: 'Form 16A Ready',
      message: `Your TDS certificate (Form 16A) for FY ${financial_year} has been generated. Total TDS: INR ${Math.round(totalTds).toLocaleString('en-IN')}`,
      type: 'payment',
      action_url: '/contractor/earnings?tab=tds',
    })

    return res.json({
      success: true,
      form_16a_id: form16a?.id,
      contractor_name: contractor?.full_name,
      financial_year,
      total_gross: Math.round(totalGross),
      total_tds: Math.round(totalTds),
      tds_rate: tdsRate,
    })
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Internal server error' })
  }
})

router.get('/contractor/transactions', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const dbUser = await syncAndGetUser(req.clerkUserId!)
    const { fy, page = '1', limit = '20' } = req.query as Record<string, string>
    const financialYear = fy || getFinancialYear()
    const { start, end } = getFYDateRange(financialYear)

    const pageNum = Math.max(1, Number.parseInt(page, 10) || 1)
    const limitNum = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20))

    const { data: txns, count, error } = await supabase
      .from('transactions')
      .select(
        `
        id, amount, tds_amount, net_amount, created_at,
        project:projects!project_id (title, city),
        builder:users!from_user_id (full_name, company_name)
      `,
        { count: 'exact' },
      )
      .eq('to_user_id', dbUser.id)
      .eq('type', 'milestone_release')
      .eq('status', 'completed')
      .gte('created_at', `${start}T00:00:00.000Z`)
      .lte('created_at', `${end}T23:59:59.999Z`)
      .order('created_at', { ascending: false })
      .range((pageNum - 1) * limitNum, pageNum * limitNum - 1)

    if (error) throw error

    return res.json({
      transactions: (txns || []).map((txn: any) => ({
        id: txn.id,
        date: txn.created_at,
        project_title: (txn.project as any)?.title || 'Unknown',
        project_city: (txn.project as any)?.city || '',
        builder_name: (txn.builder as any)?.company_name || (txn.builder as any)?.full_name || 'Unknown',
        gross_amount: toNum(txn.amount),
        tds_deducted: toNum(txn.tds_amount),
        net_received: toNum(txn.net_amount),
      })),
      total: count || 0,
      page: pageNum,
      total_pages: Math.ceil((count || 0) / limitNum),
    })
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Internal server error' })
  }
})

export default router
