import { Resend } from 'resend'

// Need to set RESEND_API_KEY in .env
const resend = new Resend(process.env.RESEND_API_KEY || 're_dummy_key_replace_me')

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

export const sendWelcomeEmail = async (email: string, name: string) => {
  try {
    const data = await resend.emails.send({
      from: 'HAQ Platform <hello@haqplatform.com>',
      to: [email],
      subject: `Welcome to HAQ, ${name}!`,
      html: `
        <div style="font-family: 'Syne', sans-serif; max-width: 600px; margin: 0 auto; padding: 40px; background-color: #111110; color: #ffffff; border-radius: 12px; border: 1px solid #333;">
          <h1 style="color: #ff4500; text-transform: uppercase;">Welcome to HAQ!</h1>
          <p style="font-size: 16px; line-height: 1.6;">Hi ${name},</p>
          <p style="font-size: 16px; line-height: 1.6;">We are thrilled to have you join our trusted construction marketplace.</p>
          <p style="font-size: 16px; line-height: 1.6;">At HAQ, your project funds are securely held in escrow, ensuring builders get trusted contractors, and contractors get guaranteed payments without delays or disputes.</p>
          <div style="margin: 40px 0;">
            <a href="${BASE_URL}/sign-in" style="background-color: #ff4500; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 16px;">Go to Dashboard</a>
          </div>
          <p style="font-size: 14px; color: #888;">If you have any questions, feel free to drop us a reply!</p>
          <hr style="border-color: #333; margin: 40px 0;"/>
          <p style="font-size: 12px; color: #555; text-align: center;">You are receiving this email because you signed up on HAQ.</p>
          <p style="font-size: 12px; color: #555; text-align: center;">
            <a href="${BASE_URL}/unsubscribe?email=${encodeURIComponent(email)}" style="color: #ff4500;">Unsubscribe from login & marketing alerts</a>
          </p>
        </div>
      `
    })
    console.log('Welcome email sent:', data)
    return { success: true, data }
  } catch (error) {
    console.error('Error sending welcome email:', error)
    return { success: false, error }
  }
}

export const sendLoginAlertEmail = async (email: string, name: string, ipData: any) => {
  try {
    const data = await resend.emails.send({
      from: 'HAQ Security <security@haqplatform.com>',
      to: [email],
      subject: 'New Sign-In to your HAQ Account',
      html: `
        <div style="font-family: 'Syne', sans-serif; max-width: 600px; margin: 0 auto; padding: 40px; background-color: #111110; color: #ffffff; border-radius: 12px; border: 1px solid #333;">
          <h2 style="color: #ff4500;">Security Alert: New Sign-In</h2>
          <p style="font-size: 16px; line-height: 1.6;">Hi ${name},</p>
          <p style="font-size: 16px; line-height: 1.6;">We noticed a new sign-in to your HAQ account.</p>
          <div style="background-color: #1a1a1a; padding: 16px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 5px 0;"><strong>Time:</strong> ${new Date().toLocaleString()}</p>
          </div>
          <p style="font-size: 16px; line-height: 1.6;">If this was you, you can safely ignore this email. If you did not sign in recently, please secure your account immediately by changing your password.</p>
          <hr style="border-color: #333; margin: 40px 0;"/>
          <p style="font-size: 12px; color: #555; text-align: center;">
            <a href="${BASE_URL}/unsubscribe?email=${encodeURIComponent(email)}" style="color: #ff4500;">Unsubscribe from login alerts</a>
          </p>
        </div>
      `
    })
    console.log('Login alert email sent:', data)
    return { success: true, data }
  } catch (error) {
    console.error('Error sending login alert email:', error)
    return { success: false, error }
  }
}

export const sendCustomOTPEmail = async (email: string, otpCode: string) => {
  try {
    const data = await resend.emails.send({
      from: 'HAQ Auth <auth@haqplatform.com>',
      to: [email],
      subject: `${otpCode} is your HAQ verification code`,
      html: `
        <div style="font-family: 'Syne', sans-serif; max-width: 600px; margin: 0 auto; padding: 40px; background-color: #111110; color: #ffffff; border-radius: 12px; border: 1px solid #333; text-align: center;">
          <h2 style="color: #ffffff;">Verify Your Identity</h2>
          <p style="font-size: 16px; line-height: 1.6; color: #aaa; margin-bottom: 30px;">Enter the following code to securely log in to your HAQ account.</p>
          <div style="font-size: 40px; font-weight: 800; letter-spacing: 8px; color: #ff4500; background-color: #1a1a1a; padding: 20px; border-radius: 12px; display: inline-block; margin-bottom: 30px;">
            ${otpCode}
          </div>
          <p style="font-size: 14px; line-height: 1.6; color: #888;">This code will expire in 10 minutes. If you did not request this, please ignore this email.</p>
        </div>
      `
    })
    console.log('Custom OTP email sent:', data)
    return { success: true, data }
  } catch (error) {
    console.error('Error sending custom OTP email:', error)
    return { success: false, error }
  }
}
