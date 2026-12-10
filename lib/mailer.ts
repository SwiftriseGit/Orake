import nodemailer, { type SendMailOptions } from "nodemailer";

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || "smtpout.secureserver.net",
  port: parseInt(process.env.EMAIL_PORT || "465", 10),
  secure: process.env.EMAIL_PORT !== "587",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
  tls: {
    rejectUnauthorized: false,
    ciphers: "SSLv3",
  },
});

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeHttpUrl(url?: string): string {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    // ignore invalid URL
  }
  return "";
}

async function sendMail(mailOptions: SendMailOptions, contextLabel: string) {
  await new Promise((resolve, reject) => {
    transporter.sendMail(mailOptions, (err, info) => {
      if (err) {
        console.error(`Error sending ${contextLabel}:`, err);
        reject(err);
      } else {
        resolve(info);
      }
    });
  });
}

export async function sendOTPEmail(
  email: string,
  otp: string,
  purpose: string = "Verification"
) {
  const safePurpose = escapeHtml(purpose);
  const safeOtp = escapeHtml(otp);
  await sendMail(
    {
      from: `"Orake" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: `Your Orake ${purpose} Code — OTP Inside`,
      html: `
        <div style="font-family: 'Helvetica Neue', Arial, sans-serif; max-width: 500px; margin: 0 auto; background: #15161b; border-radius: 20px; overflow: hidden;">
          <div style="padding: 40px 30px; text-align: center;">
            <h1 style="color: #ffffff; font-size: 28px; margin: 0 0 8px; text-transform: uppercase; letter-spacing: 2px;">
              ORAKE
            </h1>
            <p style="color: #9ca3af; font-size: 13px; text-transform: uppercase; letter-spacing: 3px; margin: 0;">
              The Soda Your Gut Was Waiting For
            </p>
          </div>
          <div style="background: #ffffff; padding: 40px 30px; text-align: center;">
            <p style="color: #6b7280; font-size: 14px; margin: 0 0 8px;">Hey there,</p>
            <h2 style="color: #15161b; font-size: 20px; margin: 0 0 24px; text-transform: uppercase; letter-spacing: 1px;">
              Your ${safePurpose} Code
            </h2>
            <div style="background: #f4f4f5; border-radius: 16px; padding: 24px; margin: 0 0 24px;">
              <span style="font-size: 36px; font-weight: 800; letter-spacing: 12px; color: #c25b5e;">
                ${safeOtp}
              </span>
            </div>
            <p style="color: #9ca3af; font-size: 13px; margin: 0 0 8px;">
              This code expires in <strong style="color: #15161b;">10 minutes</strong>.
            </p>
            <p style="color: #9ca3af; font-size: 12px; margin: 0;">
              If you didn't request this, just ignore this email.
            </p>
          </div>
          <div style="padding: 20px 30px; text-align: center;">
            <p style="color: #4b5563; font-size: 11px; margin: 0;">
              © 2026 Orake. All rights reserved.
            </p>
          </div>
        </div>
      `,
    },
    "OTP email"
  );
}

export async function sendContactEmail(data: {
  name: string;
  email: string;
  phone?: string;
  subject?: string;
  message: string;
}) {
  await sendMail(
    {
      from: `"Orake Contact Form" <${process.env.EMAIL_USER}>`,
      to: process.env.ADMIN_EMAIL,
      replyTo: data.email,
      subject: `New Contact Form Submission: ${data.subject || "General Inquiry"}`,
      html: `
        <div style="font-family: 'Helvetica Neue', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #f4f4f5; padding: 30px; border-radius: 12px;">
          <h2 style="color: #15161b; text-transform: uppercase; border-bottom: 2px solid #c25b5e; padding-bottom: 10px; margin-bottom: 20px;">
            New Message from Orake Contact Form
          </h2>
          <div style="background: #ffffff; padding: 20px; border-radius: 8px;">
            <p><strong>Name:</strong> ${escapeHtml(data.name)}</p>
            <p><strong>Email:</strong> ${escapeHtml(data.email)}</p>
            <p><strong>Phone:</strong> ${escapeHtml(data.phone || "N/A")}</p>
            <p><strong>Subject:</strong> ${escapeHtml(data.subject || "General")}</p>
            <hr style="border: 0; border-top: 1px solid #e5e7eb; margin: 20px 0;" />
            <p><strong>Message:</strong></p>
            <p style="white-space: pre-wrap; color: #4b5563;">${escapeHtml(data.message)}</p>
          </div>
        </div>
      `,
    },
    "contact email"
  );
}

export async function sendPartnerEmail(data: {
  name: string;
  companyName: string;
  email: string;
  phone: string;
  partnershipType: string;
  city: string;
  volume: string;
  details?: string;
}) {
  await sendMail(
    {
      from: `"Orake Partnership Program" <${process.env.EMAIL_USER}>`,
      to: process.env.ADMIN_EMAIL,
      replyTo: data.email,
      subject: `New Partnership Request: ${data.companyName} (${data.partnershipType})`,
      html: `
        <div style="font-family: 'Helvetica Neue', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #f4f4f5; padding: 30px; border-radius: 12px;">
          <h2 style="color: #15161b; text-transform: uppercase; border-bottom: 2px solid #de3e4f; padding-bottom: 10px; margin-bottom: 20px;">
            New Orake Partner Request
          </h2>
          <div style="background: #ffffff; padding: 20px; border-radius: 8px;">
            <p><strong>Full Name:</strong> ${escapeHtml(data.name)}</p>
            <p><strong>Company/Store Name:</strong> ${escapeHtml(data.companyName)}</p>
            <p><strong>Work Email:</strong> ${escapeHtml(data.email)}</p>
            <p><strong>Phone Number:</strong> ${escapeHtml(data.phone)}</p>
            <p><strong>Partnership Type:</strong> ${escapeHtml(data.partnershipType)}</p>
            <p><strong>City/Region:</strong> ${escapeHtml(data.city)}</p>
            <p><strong>Estimated Monthly Volume:</strong> ${escapeHtml(data.volume)}</p>
            <hr style="border: 0; border-top: 1px solid #e5e7eb; margin: 20px 0;" />
            <p><strong>Additional Details:</strong></p>
            <p style="white-space: pre-wrap; color: #4b5563;">${escapeHtml(data.details || "No additional details provided.")}</p>
          </div>
        </div>
      `,
    },
    "partner email"
  );
}

export async function sendOrderConfirmationEmail(data: {
  to: string;
  orderNumber: string;
  customerName: string;
  totalPrice: number;
  shippingAddress: {
    fullName: string;
    phone: string;
    street: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  orderItems: {
    name: string;
    quantity: number;
    price: number;
    image?: string;
  }[];
  trackUrl?: string;
}) {
  const safeTrackUrl = safeHttpUrl(data.trackUrl);
  const itemsHtml = data.orderItems
    .map((item) => {
      const safeImage = safeHttpUrl(item.image);
      const safeName = escapeHtml(item.name);
      return `
        <tr style="border-bottom: 1px solid #f3f4f6;">
          <td style="padding: 12px 8px; vertical-align: middle;">
            ${safeImage ? `<img src="${safeImage}" alt="${safeName}" width="48" height="48" style="border-radius: 8px; object-fit: contain; background: #f9fafb; vertical-align: middle; margin-right: 12px; display: inline-block;" />` : ""}
            <span style="font-weight: 600; color: #15161b; font-size: 14px;">${safeName}</span>
          </td>
          <td style="padding: 12px 8px; text-align: center; color: #6b7280; font-size: 14px;">×${item.quantity}</td>
          <td style="padding: 12px 8px; text-align: right; font-weight: 600; color: #15161b; font-size: 14px;">₹${item.price * item.quantity}</td>
        </tr>
      `;
    })
    .join("");

  await sendMail(
    {
      from: `"Orake Orders" <${process.env.EMAIL_USER}>`,
      to: data.to,
      replyTo: process.env.EMAIL_USER,
      subject: `Order Confirmed: #${data.orderNumber} — Thank You for Choosing Orake!`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #e5e7eb; box-shadow: 0 4px 20px rgba(0,0,0,0.06);">
          <div style="background: #15161b; padding: 36px 30px; text-align: center;">
            <h1 style="color: #ffffff; font-size: 30px; margin: 0 0 6px; letter-spacing: 3px; font-weight: 800;">
              ORAKE
            </h1>
            <p style="color: #9ca3af; font-size: 11px; text-transform: uppercase; letter-spacing: 2px; margin: 0;">
              Prebiotic Soda For Gut Health
            </p>
          </div>
          <div style="padding: 36px 30px;">
            <div style="display: inline-block; background: #ecfdf5; color: #059669; padding: 6px 14px; border-radius: 9999px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; margin-bottom: 16px;">
              ✓ Order Confirmed
            </div>
            <h2 style="color: #15161b; font-size: 22px; margin: 0 0 8px; font-weight: 700;">
              Thank you, ${escapeHtml(data.customerName)}!
            </h2>
            <p style="color: #4b5563; font-size: 14px; line-height: 1.6; margin: 0 0 20px;">
              We've received your order and we're getting it ready to be shipped. Your products will be delivered within <strong>7 days</strong>.
            </p>
            <div style="background: #fdf2f8; border: 1px solid #fbcfe8; border-radius: 14px; padding: 14px 18px; margin-bottom: 14px; text-align: left;">
              <p style="color: #c25b5e; font-size: 13px; font-weight: 700; margin: 0 0 3px; text-transform: uppercase; letter-spacing: 0.5px;">
                Estimated Delivery: Within 7 Days
              </p>
              <p style="color: #4b5563; font-size: 12px; margin: 0; line-height: 1.5;">
                Your order is being prepared and will be delivered to your door within 7 days. We will update your tracking link as soon as it is dispatched!
              </p>
            </div>
            <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 14px; padding: 14px 18px; margin-bottom: 24px; text-align: left;">
              <p style="color: #92400e; font-size: 13px; font-weight: 700; margin: 0 0 3px; text-transform: uppercase; letter-spacing: 0.5px;">
                12-Hour Cancellation Window
              </p>
              <p style="color: #78350f; font-size: 12px; margin: 0; line-height: 1.5;">
                Changed your mind? You can cancel this order within <strong>12 hours</strong> of placing it (as long as it has not been dispatched yet) using the <strong>Track Your Order</strong> button below or from your Orake Account Orders page.
              </p>
            </div>
            <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 14px; padding: 18px 20px; margin-bottom: 28px;">
              <table style="width: 100%;">
                <tr>
                  <td style="vertical-align: top;">
                    <p style="color: #9ca3af; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; margin: 0 0 4px;">Order Number</p>
                    <p style="color: #c25b5e; font-size: 18px; font-weight: 800; font-family: monospace; margin: 0;">#${escapeHtml(data.orderNumber)}</p>
                  </td>
                  <td style="vertical-align: top; text-align: right;">
                    <p style="color: #9ca3af; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; margin: 0 0 4px;">Payment Method</p>
                    <p style="color: #15161b; font-size: 13px; font-weight: 700; margin: 0;">Online (Razorpay)</p>
                  </td>
                </tr>
              </table>
            </div>
            ${safeTrackUrl ? `
            <div style="text-align: center; margin-bottom: 28px;">
              <a href="${safeTrackUrl}" style="display: inline-block; background: #15161b; color: #ffffff; text-decoration: none; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; padding: 14px 28px; border-radius: 9999px;">
                Track Your Order
              </a>
            </div>
            ` : ""}
            <h3 style="color: #15161b; font-size: 14px; text-transform: uppercase; letter-spacing: 1.5px; margin: 0 0 12px; font-weight: 700;">
              Items in Your Order
            </h3>
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
              <thead>
                <tr style="border-bottom: 2px solid #e5e7eb; text-align: left;">
                  <th style="padding: 8px; font-size: 11px; color: #9ca3af; text-transform: uppercase; letter-spacing: 1px;">Item</th>
                  <th style="padding: 8px; font-size: 11px; color: #9ca3af; text-transform: uppercase; letter-spacing: 1px; text-align: center;">Qty</th>
                  <th style="padding: 8px; font-size: 11px; color: #9ca3af; text-transform: uppercase; letter-spacing: 1px; text-align: right;">Price</th>
                </tr>
              </thead>
              <tbody>
                ${itemsHtml}
              </tbody>
              <tfoot>
                <tr>
                  <td colspan="2" style="padding: 16px 8px 4px; font-size: 15px; font-weight: 800; color: #15161b; text-transform: uppercase;">Total</td>
                  <td style="padding: 16px 8px 4px; font-size: 18px; font-weight: 800; color: #c25b5e; text-align: right;">₹${data.totalPrice}</td>
                </tr>
              </tfoot>
            </table>
            <div style="background: #f9fafb; border-radius: 14px; padding: 18px 20px; border: 1px solid #e5e7eb;">
              <p style="color: #9ca3af; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; margin: 0 0 8px; font-weight: 700;">Shipping To</p>
              <p style="color: #15161b; font-size: 14px; font-weight: 600; margin: 0 0 4px;">${escapeHtml(data.shippingAddress.fullName)}</p>
              <p style="color: #6b7280; font-size: 13px; line-height: 1.5; margin: 0 0 4px;">
                ${escapeHtml(data.shippingAddress.street)}, ${escapeHtml(data.shippingAddress.city)}, ${escapeHtml(data.shippingAddress.state)} - ${escapeHtml(data.shippingAddress.postalCode)}
              </p>
              <p style="color: #6b7280; font-size: 13px; margin: 0;">Phone: ${escapeHtml(data.shippingAddress.phone)}</p>
            </div>
          </div>
          <div style="background: #f9fafb; padding: 24px 30px; text-align: center; border-top: 1px solid #e5e7eb;">
            <p style="color: #6b7280; font-size: 12px; margin: 0 0 6px;">
              Questions about your order? Email us at <a href="mailto:raj@drinkorake.com" style="color: #c25b5e; text-decoration: none; font-weight: 600;">raj@drinkorake.com</a>
            </p>
            <p style="color: #9ca3af; font-size: 11px; margin: 0;">
              © 2026 Orake. All rights reserved.
            </p>
          </div>
        </div>
      `,
    },
    "order confirmation email"
  );
}

export async function sendTrackingUpdatedEmail(data: {
  to: string;
  orderNumber: string;
  customerName: string;
  trackingLink: string;
  trackUrl: string;
}) {
  const safeTrackingLink = safeHttpUrl(data.trackingLink);
  const safeTrackUrl = safeHttpUrl(data.trackUrl);
  if (!safeTrackingLink) return;

  await sendMail(
    {
      from: `"Orake Orders" <${process.env.EMAIL_USER}>`,
      to: data.to,
      replyTo: process.env.EMAIL_USER,
      subject: `Tracking Updated for Order #${data.orderNumber} — Orake`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #e5e7eb;">
          <div style="background: #15161b; padding: 32px 28px; text-align: center;">
            <h1 style="color: #ffffff; font-size: 28px; margin: 0 0 6px; letter-spacing: 3px; font-weight: 800;">ORAKE</h1>
            <p style="color: #9ca3af; font-size: 11px; text-transform: uppercase; letter-spacing: 2px; margin: 0;">Shipment Tracking Update</p>
          </div>
          <div style="padding: 32px 28px;">
            <p style="color: #15161b; font-size: 16px; font-weight: 700; margin: 0 0 10px;">Hi ${escapeHtml(data.customerName)},</p>
            <p style="color: #4b5563; font-size: 14px; line-height: 1.6; margin: 0 0 20px;">
              Tracking details for your order <strong style="color: #c25b5e;">#${escapeHtml(data.orderNumber)}</strong> have been updated.
            </p>
            <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 14px; padding: 18px 20px; margin-bottom: 24px;">
              <p style="color: #9ca3af; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; margin: 0 0 6px;">Courier Tracking Link</p>
              <a href="${safeTrackingLink}" style="color: #c25b5e; font-size: 13px; font-weight: 700; word-break: break-all;">${escapeHtml(safeTrackingLink)}</a>
            </div>
            <div style="text-align: center;">
              <a href="${safeTrackingLink}" style="display: inline-block; background: #c25b5e; color: #ffffff; text-decoration: none; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; padding: 14px 26px; border-radius: 9999px; margin-right: 8px;">
                Track Shipment
              </a>
              ${safeTrackUrl ? `
              <a href="${safeTrackUrl}" style="display: inline-block; background: #15161b; color: #ffffff; text-decoration: none; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; padding: 14px 26px; border-radius: 9999px;">
                View Order Status
              </a>
              ` : ""}
            </div>
          </div>
        </div>
      `,
    },
    "tracking email"
  );
}

export async function sendOrderVerificationOTPEmail(data: {
  to: string;
  orderNumber: string;
  otp: string;
}) {
  await sendMail(
    {
      from: `"Orake Orders" <${process.env.EMAIL_USER}>`,
      to: data.to,
      subject: `Your Verification Code for Order #${data.orderNumber} — Orake`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #e5e7eb;">
          <div style="background: #15161b; padding: 28px 24px; text-align: center;">
            <h1 style="color: #ffffff; font-size: 26px; margin: 0 0 6px; letter-spacing: 3px; font-weight: 800;">ORAKE</h1>
            <p style="color: #9ca3af; font-size: 11px; text-transform: uppercase; letter-spacing: 2px; margin: 0;">Order Verification</p>
          </div>
          <div style="padding: 32px 24px; text-align: center;">
            <p style="color: #4b5563; font-size: 14px; line-height: 1.6; margin: 0 0 20px;">
              Use this one-time code to verify your order <strong style="color: #c25b5e;">#${escapeHtml(data.orderNumber)}</strong>:
            </p>
            <div style="background: #f9fafb; border: 2px dashed #c25b5e; border-radius: 14px; padding: 18px; margin-bottom: 20px;">
              <span style="font-size: 34px; font-weight: 800; letter-spacing: 10px; color: #15161b; font-family: monospace;">${escapeHtml(data.otp)}</span>
            </div>
            <p style="color: #9ca3af; font-size: 12px; margin: 0;">
              This single-use code expires in 10 minutes. Do not share it with anyone.
            </p>
          </div>
        </div>
      `,
    },
    "order OTP email"
  );
}

export async function sendRefundInitiatedEmail(data: {
  to: string;
  orderNumber: string;
  customerName: string;
  amount: number;
  refundId: string;
  trackUrl?: string;
}) {
  const safeTrackUrl = safeHttpUrl(data.trackUrl);
  await sendMail(
    {
      from: `"Orake Orders" <${process.env.EMAIL_USER}>`,
      to: data.to,
      replyTo: process.env.EMAIL_USER,
      subject: `Order #${data.orderNumber} Cancelled & Refund Initiated — Orake`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #e5e7eb;">
          <div style="background: #15161b; padding: 30px 26px; text-align: center;">
            <h1 style="color: #ffffff; font-size: 28px; margin: 0 0 6px; letter-spacing: 3px; font-weight: 800;">ORAKE</h1>
            <p style="color: #9ca3af; font-size: 11px; text-transform: uppercase; letter-spacing: 2px; margin: 0;">Cancellation Approved</p>
          </div>
          <div style="padding: 32px 26px;">
            <p style="color: #15161b; font-size: 16px; font-weight: 700; margin: 0 0 10px;">Hi ${escapeHtml(data.customerName)},</p>
            <p style="color: #4b5563; font-size: 14px; line-height: 1.6; margin: 0 0 20px;">
              Your cancellation request for order <strong style="color: #c25b5e;">#${escapeHtml(data.orderNumber)}</strong> has been approved and a full refund of <strong>₹${data.amount}</strong> has been initiated to your original payment method via Razorpay.
            </p>
            <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 14px; padding: 16px 18px; margin-bottom: 22px;">
              <p style="color: #9ca3af; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; margin: 0 0 4px;">Razorpay Refund ID</p>
              <p style="color: #15161b; font-size: 14px; font-weight: 700; font-family: monospace; margin: 0 0 10px;">${escapeHtml(data.refundId)}</p>
              <p style="color: #6b7280; font-size: 12px; margin: 0;">Normal bank/UPI/card refunds typically settle within 5–7 business days.</p>
            </div>
            ${safeTrackUrl ? `<div style="text-align: center;"><a href="${safeTrackUrl}" style="display: inline-block; background: #15161b; color: #ffffff; text-decoration: none; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; padding: 14px 26px; border-radius: 9999px;">View Refund Status</a></div>` : ""}
          </div>
        </div>
      `,
    },
    "refund initiated email"
  );
}

export async function sendRefundProcessedEmail(data: {
  to: string;
  orderNumber: string;
  customerName: string;
  amount: number;
  refundId: string;
  arn?: string;
}) {
  await sendMail(
    {
      from: `"Orake Orders" <${process.env.EMAIL_USER}>`,
      to: data.to,
      replyTo: process.env.EMAIL_USER,
      subject: `Refund Completed for Order #${data.orderNumber} — Orake`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #e5e7eb;">
          <div style="background: #15161b; padding: 30px 26px; text-align: center;">
            <h1 style="color: #ffffff; font-size: 28px; margin: 0 0 6px; letter-spacing: 3px; font-weight: 800;">ORAKE</h1>
            <p style="color: #9ca3af; font-size: 11px; text-transform: uppercase; letter-spacing: 2px; margin: 0;">Refund Processed</p>
          </div>
          <div style="padding: 32px 26px;">
            <p style="color: #15161b; font-size: 16px; font-weight: 700; margin: 0 0 10px;">Hi ${escapeHtml(data.customerName)},</p>
            <p style="color: #4b5563; font-size: 14px; line-height: 1.6; margin: 0 0 20px;">
              Your refund of <strong>₹${data.amount}</strong> for order <strong style="color: #c25b5e;">#${escapeHtml(data.orderNumber)}</strong> has been successfully processed by Razorpay.
            </p>
            <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 14px; padding: 16px 18px;">
              <p style="color: #065f46; font-size: 12px; font-weight: 700; margin: 0 0 6px;">Refund ID: <span style="font-family: monospace;">${escapeHtml(data.refundId)}</span></p>
              ${data.arn ? `<p style="color: #047857; font-size: 12px; margin: 0;">Bank Reference (ARN/RRN): <span style="font-family: monospace;">${escapeHtml(data.arn)}</span></p>` : ""}
            </div>
          </div>
        </div>
      `,
    },
    "refund processed email"
  );
}

export async function sendCancellationRejectedEmail(data: {
  to: string;
  orderNumber: string;
  customerName: string;
  reason: string;
  trackUrl?: string;
}) {
  const safeTrackUrl = safeHttpUrl(data.trackUrl);
  await sendMail(
    {
      from: `"Orake Orders" <${process.env.EMAIL_USER}>`,
      to: data.to,
      replyTo: process.env.EMAIL_USER,
      subject: `Cancellation Update for Order #${data.orderNumber} — Orake`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #e5e7eb;">
          <div style="background: #15161b; padding: 30px 26px; text-align: center;">
            <h1 style="color: #ffffff; font-size: 28px; margin: 0 0 6px; letter-spacing: 3px; font-weight: 800;">ORAKE</h1>
            <p style="color: #9ca3af; font-size: 11px; text-transform: uppercase; letter-spacing: 2px; margin: 0;">Cancellation Update</p>
          </div>
          <div style="padding: 32px 26px;">
            <p style="color: #15161b; font-size: 16px; font-weight: 700; margin: 0 0 10px;">Hi ${escapeHtml(data.customerName)},</p>
            <p style="color: #4b5563; font-size: 14px; line-height: 1.6; margin: 0 0 18px;">
              Your cancellation request for order <strong style="color: #c25b5e;">#${escapeHtml(data.orderNumber)}</strong> could not be approved.
            </p>
            <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 14px; padding: 16px 18px; margin-bottom: 22px;">
              <p style="color: #991b1b; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; margin: 0 0 4px;">Reason</p>
              <p style="color: #7f1d1d; font-size: 13px; margin: 0; line-height: 1.5;">${escapeHtml(data.reason)}</p>
            </div>
            ${safeTrackUrl ? `<div style="text-align: center;"><a href="${safeTrackUrl}" style="display: inline-block; background: #15161b; color: #ffffff; text-decoration: none; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; padding: 14px 26px; border-radius: 9999px;">Track Your Order</a></div>` : ""}
          </div>
        </div>
      `,
    },
    "cancellation rejected email"
  );
}
