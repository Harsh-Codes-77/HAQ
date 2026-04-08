import Link from 'next/link'
import { Twitter, Linkedin, Instagram } from 'lucide-react'
import BrandLogo from '@/components/shared/BrandLogo'

export default function Footer() {
  return (
    <footer className="bg-bg pt-24 pb-12 overflow-hidden border-t border-primary/20 relative">
      
      {/* Background large subtle text */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[60%] w-full flex justify-center pointer-events-none opacity-[0.02] select-none">
        <span className="font-syne font-extrabold text-[25vw] text-text whitespace-nowrap">DROITS</span>
      </div>

      <div className="max-w-7xl mx-auto px-6 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-20">
          
          {/* Brand Col */}
          <div className="md:col-span-1">
            <Link href="/landing" className="flex items-center gap-2 mb-6 group">
              <BrandLogo
                text="DROITS"
                iconClassName="w-6 h-6 transition-transform group-hover:scale-110"
                textClassName="text-2xl"
              />
            </Link>
            <p className="text-muted text-sm mb-6 max-w-xs">
              Work Done. Payment Secured.<br />
              India&apos;s first escrow-based construction marketplace securing payments and enforcing trust.
            </p>
            <div className="flex gap-4">
              <a href="#" className="w-10 h-10 rounded-full bg-surface border border-border flex items-center justify-center text-muted hover:text-primary hover:border-primary/50 transition-colors">
                <Twitter className="w-4 h-4" />
              </a>
              <a href="#" className="w-10 h-10 rounded-full bg-surface border border-border flex items-center justify-center text-muted hover:text-primary hover:border-primary/50 transition-colors">
                <Linkedin className="w-4 h-4" />
              </a>
              <a href="#" className="w-10 h-10 rounded-full bg-surface border border-border flex items-center justify-center text-muted hover:text-primary hover:border-primary/50 transition-colors">
                <Instagram className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Links Col 1 */}
          <div>
            <h4 className="font-syne font-semibold text-text mb-6">Product</h4>
            <ul className="space-y-4">
              <li><Link href="/#how-it-works" className="text-muted hover:text-primary text-sm transition-colors">How it Works</Link></li>
              <li><Link href="/#pricing" className="text-muted hover:text-primary text-sm transition-colors">Pricing</Link></li>
              <li><Link href="/escrow-mechanism" className="text-muted hover:text-primary text-sm transition-colors">Escrow Mechanism</Link></li>
              <li><Link href="/dispute-resolution" className="text-muted hover:text-primary text-sm transition-colors">Dispute Resolution</Link></li>
            </ul>
          </div>

          {/* Links Col 2 */}
          <div>
            <h4 className="font-syne font-semibold text-text mb-6">For Builders</h4>
            <ul className="space-y-4">
              <li><Link href="/builder/projects/new" className="text-muted hover:text-primary text-sm transition-colors">Post a Project</Link></li>
              <li><Link href="/contractors" className="text-muted hover:text-primary text-sm transition-colors">Browse Contractors</Link></li>
              <li><Link href="/builder/guidelines" className="text-muted hover:text-primary text-sm transition-colors">Builder Guidelines</Link></li>
              <li><Link href="/success-stories" className="text-muted hover:text-primary text-sm transition-colors">Success Stories</Link></li>
            </ul>
          </div>

          {/* Links Col 3 */}
          <div>
            <h4 className="font-syne font-semibold text-text mb-6">For Contractors</h4>
            <ul className="space-y-4">
              <li><Link href="/projects" className="text-muted hover:text-primary text-sm transition-colors">Find Projects</Link></li>
              <li><Link href="/pro-plans" className="text-muted hover:text-primary text-sm transition-colors">Pro Plans</Link></li>
              <li><Link href="/kyc" className="text-muted hover:text-primary text-sm transition-colors">KYC Requirements</Link></li>
              <li><Link href="/payment-schedule" className="text-muted hover:text-primary text-sm transition-colors">Payment Schedule</Link></li>
            </ul>
          </div>

        </div>

        {/* Bottom Bar */}
        <div className="pt-8 border-t border-border/50 flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-muted text-sm border-2 border-transparent">
            © {new Date().getFullYear()} DROITS Technologies Pvt. Ltd. All rights reserved.
          </p>
          <p className="text-muted text-sm flex items-center gap-1 font-medium">
            Made with <span className="text-red" aria-hidden="true">❤️</span> for Bharatiya Nirman
          </p>
          <div className="flex gap-4 text-sm">
            <Link href="#" className="text-muted hover:text-text transition-colors">Privacy Policy</Link>
            <Link href="#" className="text-muted hover:text-text transition-colors">Terms of Service</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
