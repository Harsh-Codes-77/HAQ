'use client'

import { useRef } from 'react'
import Link from 'next/link'
import { SignIn } from '@clerk/nextjs'
import { ArrowRight, BadgeCheck, Clock3, ShieldCheck } from 'lucide-react'
import BrandLogo from '@/components/shared/BrandLogo'
import { gsap, useGSAP } from '@/lib/gsap'

const valuePoints = [
    {
        title: 'Milestone Snapshot',
        copy: 'Check active milestones, pending approvals, and payouts from a single dashboard view.',
    },
    {
        title: 'Escrow Visibility',
        copy: 'Track protected project funds and release status with transparent workflow history.',
    },
    {
        title: 'Fast Team Coordination',
        copy: 'Jump back into builder-contractor collaboration without losing context.',
    },
]

const trustSignals = [
    'Secure role-based access for builders, contractors, and admins',
    'Milestone and escrow records stay auditable across every project stage',
    'Built for repeat project workflows and high-value delivery cycles',
]

export default function SignInPage() {
    const rootRef = useRef<HTMLDivElement>(null)
    const navRef = useRef<HTMLDivElement>(null)
    const contentRef = useRef<HTMLDivElement>(null)
    const formShellRef = useRef<HTMLDivElement>(null)
    const borderGlowRef = useRef<HTMLDivElement>(null)
    const glowRef = useRef<HTMLDivElement>(null)
    const valueRefs = useRef<(HTMLDivElement | null)[]>([])
    const floatRefs = useRef<(HTMLDivElement | null)[]>([])
    const borderWaveRefs = useRef<(HTMLDivElement | null)[]>([])

    useGSAP(
        () => {
            const introTargets = [navRef.current, contentRef.current].filter(Boolean) as HTMLElement[]
            if (introTargets.length) {
                gsap.set(introTargets, { clearProps: 'opacity,visibility,transform' })
                gsap.fromTo(
                    introTargets,
                    {
                        y: 22,
                        autoAlpha: 0,
                    },
                    {
                        y: 0,
                        autoAlpha: 1,
                        duration: 0.72,
                        stagger: 0.1,
                        ease: 'power3.out',
                        clearProps: 'opacity,visibility,transform',
                    }
                )
            }

            const cards = valueRefs.current.filter(Boolean) as HTMLDivElement[]
            if (cards.length) {
                gsap.set(cards, { clearProps: 'opacity,visibility,transform' })
                gsap.fromTo(
                    cards,
                    {
                        x: -16,
                        autoAlpha: 0,
                    },
                    {
                        x: 0,
                        autoAlpha: 1,
                        duration: 0.56,
                        stagger: 0.08,
                        ease: 'power2.out',
                        delay: 0.24,
                        clearProps: 'opacity,visibility,transform',
                    }
                )
            }

            const floatingNodes = floatRefs.current.filter(Boolean) as HTMLDivElement[]
            floatingNodes.forEach((node, idx) => {
                gsap.to(node, {
                    x: idx % 2 === 0 ? 24 : -18,
                    y: idx % 2 === 0 ? -28 : 20,
                    scale: idx === 1 ? 1.08 : 0.94,
                    duration: 5 + idx,
                    repeat: -1,
                    yoyo: true,
                    ease: 'sine.inOut',
                })
            })

            if (glowRef.current) {
                gsap.to(glowRef.current, {
                    scale: 1.1,
                    opacity: 0.42,
                    duration: 3.8,
                    ease: 'sine.inOut',
                    repeat: -1,
                    yoyo: true,
                })
            }

            if (borderGlowRef.current) {
                gsap.to(borderGlowRef.current, {
                    rotate: 360,
                    duration: 7.5,
                    ease: 'none',
                    repeat: -1,
                })
                gsap.to(borderGlowRef.current, {
                    autoAlpha: 0.95,
                    duration: 2.8,
                    ease: 'sine.inOut',
                    repeat: -1,
                    yoyo: true,
                })
            }

            const waveBorders = borderWaveRefs.current.filter(Boolean) as HTMLDivElement[]
            waveBorders.forEach((wave, idx) => {
                const targetScale = 1.05 + idx * 0.04
                const targetOpacity = Math.max(0.1, 0.34 - idx * 0.08)

                gsap.set(wave, { scale: 1, autoAlpha: 0 })
                gsap.timeline({ repeat: -1, delay: idx * 0.45 })
                    .to(wave, {
                        autoAlpha: targetOpacity,
                        duration: 0.42,
                        ease: 'sine.out',
                    })
                    .to(wave, {
                        scale: targetScale,
                        autoAlpha: 0,
                        duration: 2.05,
                        ease: 'sine.out',
                    })
            })

            return () => {
                const resetTargets = [
                    navRef.current,
                    contentRef.current,
                    borderGlowRef.current,
                    ...borderWaveRefs.current,
                    ...valueRefs.current,
                ].filter(Boolean) as HTMLElement[]

                if (resetTargets.length) {
                    gsap.set(resetTargets, { clearProps: 'opacity,visibility,transform' })
                }
            }
        },
        { scope: rootRef }
    )

    return (
        <div ref={rootRef} className="relative min-h-screen overflow-hidden bg-bg">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(63,185,80,0.12),transparent_45%),radial-gradient(circle_at_80%_18%,rgba(63,185,80,0.08),transparent_35%)]" />
            <div className="pointer-events-none absolute inset-0 organic-dot-grid opacity-50" />

            <div
                ref={(node) => {
                    floatRefs.current[0] = node
                }}
                className="pointer-events-none absolute left-[8%] top-[12%] h-56 w-56 rounded-full bg-primary/8 blur-3xl"
            />
            <div
                ref={(node) => {
                    floatRefs.current[1] = node
                }}
                className="pointer-events-none absolute bottom-[10%] right-[6%] h-72 w-72 rounded-full bg-primary/10 blur-3xl"
            />
            <div
                ref={(node) => {
                    floatRefs.current[2] = node
                }}
                className="pointer-events-none absolute right-[22%] top-[36%] h-40 w-40 rounded-full bg-card blur-2xl"
            />

            <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-7xl flex-col px-3 py-4 sm:px-6 sm:py-7 lg:px-12">
                <div ref={navRef} className="flex items-center justify-between gap-3 pb-5 sm:pb-10">
                    <Link href="/landing" className="group inline-flex items-center gap-2">
                        <BrandLogo
                            text="DROITS"
                            iconClassName="transition-transform duration-300 group-hover:rotate-6"
                            textClassName="text-xl sm:text-2xl"
                        />
                    </Link>

                    <Link
                        href="/sign-up"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-border/80 bg-surface/90 px-3 py-1.5 text-xs font-medium text-text hover:border-primary/40 hover:text-primary sm:gap-2 sm:px-4 sm:py-2 sm:text-sm"
                    >
                        Create an account
                        <ArrowRight className="h-4 w-4" />
                    </Link>
                </div>

                <div className="grid flex-1 items-center gap-7 sm:gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
                    <section ref={contentRef} className="space-y-5 sm:space-y-8">
                        <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-primary sm:text-sm">
                            <ShieldCheck className="h-4 w-4" />
                            Secure Workspace Access
                        </div>

                        <div className="max-w-2xl space-y-3 sm:space-y-4">
                            <h1 className="font-syne text-[1.9rem] font-bold leading-tight tracking-tight text-text sm:text-5xl lg:text-[3.35rem]">
                                Welcome back. Continue your projects with confidence.
                            </h1>
                            <p className="max-w-xl text-sm leading-relaxed text-muted sm:text-lg">
                                Sign in to manage milestones, track escrow activity, and keep delivery momentum across your construction workflows.
                            </p>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            {valuePoints.map((point, idx) => (
                                <div
                                    key={point.title}
                                    ref={(node) => {
                                        valueRefs.current[idx] = node
                                    }}
                                    className="rounded-2xl border border-border/80 bg-surface/95 p-4"
                                >
                                    <h3 className="mb-2 text-sm font-semibold text-text sm:text-base">{point.title}</h3>
                                    <p className="text-sm leading-relaxed text-muted">{point.copy}</p>
                                </div>
                            ))}
                        </div>

                        <div className="rounded-2xl border border-border/80 bg-card/85 p-5">
                            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-text sm:text-base">
                                <BadgeCheck className="h-4 w-4 text-primary" />
                                What you can do after sign in
                            </div>

                            <div className="space-y-2.5 text-sm text-muted">
                                {trustSignals.map((signal) => (
                                    <p key={signal} className="flex items-start gap-2.5 leading-relaxed">
                                        <span className="mt-[7px] inline-block h-1.5 w-1.5 rounded-full bg-primary" />
                                        <span>{signal}</span>
                                    </p>
                                ))}
                            </div>

                            <div className="mt-4 inline-flex items-center gap-2 rounded-lg border border-border/80 bg-surface/90 px-3 py-2 text-xs font-medium text-muted sm:text-sm">
                                <Clock3 className="h-4 w-4 text-primary" />
                                Most teams are back in the dashboard in under 30 seconds
                            </div>
                        </div>
                    </section>

                    <section className="relative w-full">
                        <div
                            ref={glowRef}
                            className="pointer-events-none absolute inset-2 rounded-[20px] bg-primary/12 blur-xl sm:inset-3 sm:rounded-[24px] sm:blur-2xl"
                        />

                        <div className="relative mx-auto w-full max-w-[32rem]">
                            <div
                                ref={(node) => {
                                    borderWaveRefs.current[0] = node
                                }}
                                className="pointer-events-none absolute inset-0 rounded-[20px] border border-primary/35 opacity-0 sm:rounded-[24px]"
                            />
                            <div
                                ref={(node) => {
                                    borderWaveRefs.current[1] = node
                                }}
                                className="pointer-events-none absolute -inset-[4px] rounded-[24px] border border-primary/25 opacity-0 sm:-inset-[6px] sm:rounded-[28px]"
                            />
                            <div
                                ref={(node) => {
                                    borderWaveRefs.current[2] = node
                                }}
                                className="pointer-events-none absolute -inset-[8px] rounded-[28px] border border-primary/15 opacity-0 sm:-inset-[10px] sm:rounded-[32px]"
                            />

                            <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[20px] p-[1.2px] sm:rounded-[24px]">
                                <div
                                    ref={borderGlowRef}
                                    className="absolute -inset-[58%] bg-[conic-gradient(from_0deg,transparent_0deg,rgba(63,185,80,0.9)_44deg,rgba(63,185,80,0.24)_110deg,transparent_170deg,transparent_232deg,rgba(63,185,80,0.78)_290deg,transparent_360deg)] opacity-75"
                                />
                            </div>

                            <div
                                ref={formShellRef}
                                className="relative isolate w-full overflow-hidden rounded-[20px] border border-border/80 bg-card p-2.5 shadow-[0_30px_80px_-45px_rgba(0,0,0,0.9)] sm:rounded-[24px] sm:p-4"
                            >
                                <div className="relative z-10">
                                    <SignIn
                                        forceRedirectUrl="/auth-redirect"
                                        fallbackRedirectUrl="/auth-redirect"
                                        signUpUrl="/sign-up"
                                        appearance={{
                                            variables: {
                                                colorPrimary: 'var(--primary)',
                                                colorBackground: 'transparent',
                                                colorInputBackground: 'var(--surface)',
                                                colorInputText: 'var(--text)',
                                                colorText: 'var(--text)',
                                                colorTextSecondary: 'var(--muted)',
                                                borderRadius: '12px',
                                            },
                                            elements: {
                                                rootBox: 'mx-auto w-full max-w-full min-w-0',
                                                main: 'w-full max-w-full bg-transparent',
                                                cardBox: 'w-full max-w-full shadow-none',
                                                card: 'w-full max-w-full border-0 bg-transparent p-0 shadow-none',
                                                headerTitle: 'font-syne text-xl font-bold tracking-tight text-text sm:text-2xl',
                                                headerSubtitle: 'text-sm text-muted',
                                                socialButtonsBlockButton:
                                                    'h-11 rounded-xl border border-border/80 bg-surface text-text hover:bg-card hover:text-text',
                                                socialButtonsBlockButtonText: 'font-medium',
                                                dividerLine: 'bg-border',
                                                dividerText: 'bg-card px-2 text-muted',
                                                formFieldLabel: 'pb-1 text-sm font-medium text-text',
                                                formFieldInput:
                                                    'h-11 rounded-xl border border-border/80 bg-surface text-text shadow-none focus:border-primary focus:ring-1 focus:ring-primary',
                                                formButtonPrimary:
                                                    'h-11 rounded-xl bg-primary text-base font-semibold text-bg shadow-[0_14px_32px_-20px_rgba(63,185,80,0.9)] hover:bg-primary-dark',
                                                footer: 'hidden',
                                                footerActionText: 'text-muted',
                                                footerActionLink: 'font-medium text-primary hover:text-primary-dark',
                                                formResendCodeLink: 'text-primary hover:text-primary-dark',
                                                identityPreviewText: 'text-text',
                                                identityPreviewEditButtonIcon: 'text-primary',
                                            },
                                        }}
                                    />
                                </div>
                            </div>
                        </div>
                    </section>
                </div>
            </div>
        </div>
    )
}
