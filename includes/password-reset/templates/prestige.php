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
<body style="margin:0; padding:0; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color:#e9e6f2; direction:{text_direction};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#e9e6f2;">
    <tr>
      <td align="center" style="padding:48px 16px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px; width:100%; background-color:#ffffff; border-radius:20px; overflow:hidden; box-shadow:0 14px 44px rgba(30,27,75,0.18);">

          <tr>
            <td style="background:linear-gradient(135deg,#171229 0%,#2a2050 55%,#3b2f6b 100%); padding:44px 32px 30px; text-align:center;">
              <?php if ($header_type === 'site_name'): ?>
                <div style="display:inline-block; background:#ffffff; border-radius:60px; padding:18px 34px; box-shadow:0 8px 24px rgba(0,0,0,0.25); max-width:88%;">
                  <div style="font-size:19px; font-weight:700; color:#2a2050; font-family:Georgia, 'Times New Roman', serif; line-height:1.4; word-break:break-word; overflow-wrap:anywhere;">{site_name}</div>
                </div>
              <?php else: ?>
                <div style="display:inline-block; background:#ffffff; border-radius:60px; padding:14px 30px; box-shadow:0 12px 30px rgba(0,0,0,0.28); max-width:88%; border:1px solid #d4af37;">
                  <div style="line-height:0; text-align:center;">{site_logo}</div>
                </div>
              <?php endif; ?>
              <h1 style="margin:28px 0 0; color:#ffffff; font-family:Georgia, 'Times New Roman', serif; font-size:30px; font-weight:400; letter-spacing:1px; text-shadow:0 2px 6px rgba(0,0,0,0.2);"><?php echo esc_html__('Password Reset Request', 'dracodesk'); ?></h1>
              <div style="margin:16px auto 0; width:44px; height:1px; background:#d4af37;"></div>
              <div style="color:#d4af37; font-size:16px; margin-top:8px;">&#10070;</div>
            </td>
          </tr>

          <tr>
            <td style="padding:36px 40px 0; color:#4a4463; font-size:15px; line-height:1.9;">
              <?php if (trim((string)$customer_name) !== ''): ?>
                <h2 style="margin:0 0 16px; color:#221c44; font-size:19px; font-weight:700; font-family:Georgia, 'Times New Roman', serif;"><?php echo esc_html__('Hello', 'dracodesk'); ?> {customer_name}</h2>
              <?php endif; ?>
              <p style="margin:0 0 10px;"><?php echo esc_html__('A request was made to reset the password for your account. To keep your account secure, use the one-time code below.', 'dracodesk'); ?></p>
            </td>
          </tr>

          <tr>
            <td align="center" style="padding:30px 40px 4px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #d8cfef; border-radius:16px; background:#faf8ff;">
                <tr>
                  <td align="center" style="padding:28px 24px;" dir="ltr">
                    <div style="font-size:11px; font-weight:700; letter-spacing:4px; text-transform:uppercase; color:#9d8fc9; margin-bottom:14px;"><?php echo esc_html__('Your one-time code', 'dracodesk'); ?></div>
                    <div style="font-family:'Courier New', Courier, monospace; font-size:34px; font-weight:700; letter-spacing:8px; padding-left:8px; color:#2a2050; line-height:1.2; direction:ltr; unicode-bidi:embed; white-space:nowrap;">{verification_code}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td align="center" style="padding:20px 40px 0;">
              <p style="margin:0; color:#4a4463; font-size:14px; line-height:1.8;">
                <?php echo esc_html__('This code is valid for', 'dracodesk'); ?> <strong style="color:#221c44;">{code_expiry_minutes} <?php echo esc_html__('minutes', 'dracodesk'); ?></strong>
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 40px 0;">
              <p style="margin:0; color:#7a7494; font-size:13px; line-height:1.8;">
                <?php echo esc_html__('For your security, please do not share this code with anyone. Our team will never ask you for it.', 'dracodesk'); ?>
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:22px 40px 0;">
              <p style="margin:0; color:#7a7494; font-size:13px; line-height:1.8;">
                <?php echo esc_html__("If you didn't request this reset, you can safely ignore this email.", 'dracodesk'); ?>
              </p>
            </td>
          </tr>

          <tr>
            <td style="background:#faf8ff; padding:28px 40px; text-align:center; border-top:1px solid #efeafb;">
              <p style="margin:0 0 8px; color:#4a4463; font-size:13px;"><?php echo esc_html__('This email was sent to', 'dracodesk'); ?> <span style="color:#221c44; font-weight:600; unicode-bidi:plaintext;">{customer_email}</span></p>
              <p style="margin:0; color:#4a4463; font-size:12px;">&copy; {current_year} {site_name}. <?php echo esc_html__('All rights reserved.', 'dracodesk'); ?></p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>