<?php
if (!defined('ABSPATH')) { exit; }
?>
<!DOCTYPE html>
<html dir="{text_direction}" lang="{lang_code}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title><?php echo esc_html__('Password Reset Code', 'dracodesk'); ?></title>
</head>
<body style="margin:0; padding:0; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color:#f4f6fa; direction:{text_direction};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f6fa;">
    <tr>
      <td align="center" style="padding:44px 16px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px; width:100%; background-color:#ffffff; border-radius:16px; overflow:hidden; box-shadow:0 8px 32px rgba(15,23,42,0.10);">

          <tr>
            <td align="center" style="padding:44px 32px 4px;">
              <?php if ($header_type === 'site_name'): ?>
                <div style="font-size:24px; font-weight:800; color:#1e293b; letter-spacing:0.5px; line-height:1.4; word-break:break-word; overflow-wrap:anywhere; max-width:100%;">{site_name}</div>
              <?php else: ?>
                <div style="max-width:240px; margin:0 auto; text-align:center; line-height:0;">{site_logo}</div>
              <?php endif; ?>
            </td>
          </tr>

          <tr>
            <td align="center" style="padding:22px 32px 0;">
              <div style="display:inline-block; font-size:11px; font-weight:700; letter-spacing:3px; text-transform:uppercase; color:#6366f1; background:#eef2ff; border-radius:999px; padding:7px 16px;"><?php echo esc_html__('Account Security', 'dracodesk'); ?></div>
              <h1 style="margin:16px 0 0; color:#0f172a; font-size:26px; font-weight:800;"><?php echo esc_html__('Reset Your Password', 'dracodesk'); ?></h1>
            </td>
          </tr>

          <tr>
            <td style="padding:26px 32px 0; color:#475569; font-size:15px; line-height:1.8;">
              <?php if (trim((string)$customer_name) !== ''): ?>
                <h2 style="margin:0 0 14px; color:#1e293b; font-size:18px; font-weight:700;"><?php echo esc_html__('Hello', 'dracodesk'); ?> {customer_name}</h2>
              <?php endif; ?>
              <p style="margin:0;"><?php echo esc_html__('We received a request to reset the password for your account. Use the verification code below to complete the reset process.', 'dracodesk'); ?></p>
            </td>
          </tr>

          <tr>
            <td align="center" style="padding:28px 32px 4px;" dir="ltr">
              <div style="display:inline-block; background:#f8fafc; border:2px dashed #c7d2fe; border-radius:16px; padding:26px 40px;">
                <div style="font-size:11px; font-weight:700; letter-spacing:2px; text-transform:uppercase; color:#64748b; margin-bottom:10px;"><?php echo esc_html__('Your verification code', 'dracodesk'); ?></div>
                <div style="font-family:'Courier New', Courier, monospace; font-size:34px; font-weight:700; letter-spacing:8px; padding-left:8px; text-indent:0; color:#4338ca; line-height:1.2; direction:ltr; unicode-bidi:embed; white-space:nowrap;">{verification_code}</div>
              </div>
            </td>
          </tr>

          <tr>
            <td align="center" style="padding:20px 32px 0;">
              <p style="margin:0; color:#475569; font-size:14px; line-height:1.8;">
                <?php echo esc_html__('This code is valid for', 'dracodesk'); ?> <strong style="color:#0f172a;">{code_expiry_minutes} <?php echo esc_html__('minutes', 'dracodesk'); ?></strong>
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 32px 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#fffbeb; border-radius:12px; border:1px solid #fde68a;">
                <tr>
                  <td style="padding:16px 20px; color:#92400e; font-size:13px; line-height:1.7;">
                    <?php echo esc_html__("If you didn't request this, you can safely ignore this email. Your password will not change unless you enter this code.", 'dracodesk'); ?>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 32px 0;">
              <p style="margin:0; color:#64748b; font-size:14px; line-height:1.7;">
                <?php echo esc_html__('Need help?', 'dracodesk'); ?>
                <?php if (trim((string)$support_email) !== ''): ?>
                  &nbsp;<?php echo esc_html__('Contact us at', 'dracodesk'); ?> <a href="mailto:{support_email}" style="color:#6366f1; text-decoration:none; font-weight:600;">{support_email}</a>
                <?php endif; ?>
                <?php if (trim((string)$support_phone) !== ''): ?>
                  &nbsp;·&nbsp; <span style="color:#334155; font-weight:600; unicode-bidi:plaintext;">{support_phone}</span>
                <?php endif; ?>
              </p>
            </td>
          </tr>

          <tr>
            <td style="background:#f8fafc; padding:28px 32px; text-align:center; border-top:1px solid #e2e8f0;">
              <p style="margin:0 0 8px; color:#64748b; font-size:13px;"><?php echo esc_html__('This email was sent to', 'dracodesk'); ?> <span style="color:#334155; font-weight:600; unicode-bidi:plaintext;">{customer_email}</span></p>
              <p style="margin:0; color:#94a3b8; font-size:12px;">&copy; {current_year} {site_name}. <?php echo esc_html__('All rights reserved.', 'dracodesk'); ?></p>
              <p style="margin:8px 0 0; color:#94a3b8; font-size:12px;"><a href="{site_url}" style="color:#6366f1; text-decoration:none;">{site_url}</a></p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>