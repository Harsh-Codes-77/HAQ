import { SignIn } from '@clerk/nextjs'

export default function SignInPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-bg relative overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-primary/5 rounded-full blur-[100px] pointer-events-none" />
        <div className="z-10 relative">
            <SignIn
                forceRedirectUrl="/auth-redirect"
                fallbackRedirectUrl="/auth-redirect"
                appearance={{
                    elements: {
                        rootBox: "mx-auto",
                        card: "bg-surface border border-border/60 shadow-2xl rounded-2xl",
                        headerTitle: "font-syne text-text text-2xl font-bold",
                        headerSubtitle: "text-muted",
                        socialButtonsBlockButton: "border border-border/60 bg-card hover:bg-surface text-text hover:text-text",
                        socialButtonsBlockButtonText: "font-medium",
                        dividerLine: "bg-border",
                        dividerText: "text-muted bg-surface",
                        formFieldLabel: "text-text font-medium",
                        formFieldInput: "bg-card border-border/60 text-text focus:border-primary focus:ring-1 focus:ring-primary rounded-xl",
                        formButtonPrimary: "bg-primary hover:bg-primary-dark text-bg font-bold rounded-xl",
                        footerActionText: "text-muted",
                        footerActionLink: "text-primary hover:text-primary-dark",
                        identityPreviewText: "text-text",
                        identityPreviewEditButtonIcon: "text-primary",
                    }
                }} 
            />
        </div>
    </div>
  )
}
