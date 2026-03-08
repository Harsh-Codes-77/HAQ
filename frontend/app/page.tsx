import Navbar from '@/components/shared/Navbar'
import HeroSection from '@/components/landing/HeroSection'
import ProblemSection from '@/components/landing/ProblemSection'
import HowItWorksSection from '@/components/landing/HowItWorksSection'
import TrustStatsSection from '@/components/landing/TrustStatsSection'
import FeaturesGridSection from '@/components/landing/FeaturesGridSection'
import TestimonialsSection from '@/components/landing/TestimonialsSection'
import PricingSection from '@/components/landing/PricingSection'
import FaqSection from '@/components/landing/FaqSection'
import Footer from '@/components/shared/Footer'

export default function Home() {
  return (
    <main className="min-h-screen relative page-wrapper">
      <Navbar />
      <HeroSection />
      <ProblemSection />
      <HowItWorksSection />
      <TrustStatsSection />
      <FeaturesGridSection />
      <TestimonialsSection />
      <PricingSection />
      <FaqSection />
      <Footer />
    </main>
  )
}
