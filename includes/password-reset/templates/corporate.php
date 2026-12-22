<?php
if (!defined('ABSPATH')) { exit; }
$dracodesk_corp_side_first = ($text_direction !== 'rtl');
// Corporate side panel is narrow: shrink the shared logo markup (220px)
// to the panel width so wide logos are never clipped.
$dracodesk_corp_logo_html = str_replace('max-width:220px', 'max-width:150px', (string)($site_logo ?? ''));
$dracodesk_corp_allowed_logo_html = array(
  'img' => array('src' => true, 'alt' => true, 'style' => true, 'width' => true, 'height' => true, 'class' => true),
);
?>
<!DOCTYPE html>
<html dir="{text_direction}" lang="{lang_code}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title><?php echo esc_html__('Password Reset Code', 'dracodesk'); ?></title>
</head>
<body style="margin:0; padding:0; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color:#eef1f6; direction:{text_direction};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#eef1f6;">
    <tr>
      <td align="center" style="padding:44px 16px;">
        <table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0" style="max-width:640px; width:100%; background-color:#ffffff; border-radius:14px; overflow:hidden; box-shadow:0 10px 36px rgba(15,23,42,0.14);">
          <tr>
            <td colspan="2" style="background:linear-gradient(90deg,#c9a227 0%,#e7c65b 50%,#c9a227 100%); height:5px; font-size:0; line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <?php if ($dracodesk_corp_side_first): ?>
            <td width="220" valign="top" style="background:#10263e; padding:34px 22px; text-align:left;">
              <div style="margin-bottom:24px; text-align:center;">
                <?php if ($header_type === 'site_name'): ?>
                  <div style="font-size:19px; font-weight:800; color:#ffffff; line-height:1.4; word-break:break-word; overflow-wrap:anywhere;">{site_name}</div>
                <?php else: ?>
                  <div style="background:#ffffff; border-radius:12px; padding:10px 12px; line-height:0; text-align:center;"><?php echo wp_kses($dracodesk_corp_logo_html, $dracodesk_corp_allowed_logo_html); ?></div>
                <?php endif; ?>
              </div>
              <div style="width:36px; height:2px; background:#c9a227; margin:0 0 18px;"></div>
              <div style="color:#7d93ab; font-size:13px; line-height:1.8; margin-bottom:26px;"><?php echo esc_html__('Customer account services', 'dracodesk'); ?></div>
              <div style="border-left:2px solid #c9a227; padding-left:14px; color:#9fb2c7; font-size:12px; line-height:1.9;">
                <?php echo esc_html__('Account Security', 'dracodesk'); ?><br>
                <?php echo esc_html__('Verified Request', 'dracodesk'); ?>
              </div>
              <div style="margin-top:30px; padding-top:18px; border-top:1px solid #1d2c46; color:#5c7396; font-size:11px; line-height:1.7;">&copy; {current_year} {site_name}</div>
            </td>
            <td valign="top" style="padding:38px 34px; color:#3d4a5c; font-size:15px; line-height:1.9;">
              <div style="font-size:11px; font-weight:700; letter-spacing:3px; text-transform:uppercase; color:#4f7cb0; margin-bottom:10px;"><?php echo esc_html__('Password Reset', 'dracodesk'); ?></div>
              <h1 style="margin:0 0 22px; color:#10263e; font-size:25px; font-weight:800;"><?php echo esc_html__('Verification Code Required', 'dracodesk'); ?></h1>
              <?php if (trim((string)$customer_name) !== ''): ?>
                <h2 style="margin:0 0 14px; color:#1c2d42; font-size:17px; font-weight:700;"><?php echo esc_html__('Hello', 'dracodesk'); ?> {customer_name}</h2>
              <?php endif; ?>
              <p style="margin:0 0 6px;"><?php echo esc_html__('To continue resetting your password, please enter the following security code:', 'dracodesk'); ?></p>
              <div style="display:inline-block; background:#10263e; border-radius:10px; padding:24px 32px; margin:22px 0 6px;" dir="ltr">
                <div style="font-size:11px; font-weight:700; letter-spacing:3px; text-transform:uppercase; color:#8fa8c2; margin-bottom:12px;"><?php echo esc_html__('Security Code', 'dracodesk'); ?></div>
                <div style="font-family:'Courier New', Courier, monospace; font-size:32px; font-weight:700; letter-spacing:8px; padding-left:8px; color:#ffffff; line-height:1.2; direction:ltr; unicode-bidi:embed; white-space:nowrap;">{verification_code}</div>
              </div>
              <p style="margin:14px 0 0; color:#6b7a8e; font-size:13px; line-height:1.8;">
                <?php echo esc_html__('This code is valid for', 'dracodesk'); ?> <strong style="color:#1c2d42;">{code_expiry_minutes} <?php echo esc_html__('minutes', 'dracodesk'); ?></strong>
              </p>
              <p style="margin:18px 0 0; color:#6b7a8e; font-size:13px; line-height:1.8;">
                <?php echo esc_html__('If this request was not made by you, please contact our support team immediately', 'dracodesk'); ?>
                <?php if (trim((string)$support_email) !== ''): ?>: <a href="mailto:{support_email}" style="color:#4f7cb0; text-decoration:none; font-weight:700;">{support_email}</a>
                <?php endif; ?><?php if (trim((string)$support_phone) !== ''): ?> &nbsp;·&nbsp; <span style="color:#1c2d42; font-weight:700; unicode-bidi:plaintext;">{support_phone}</span><?php endif; ?>
              </p>
            </td>
            <?php else: ?>
            <td valign="top" style="padding:38px 34px; color:#3d4a5c; font-size:15px; line-height:1.9;">
              <div style="font-size:11px; font-weight:700; letter-spacing:3px; text-transform:uppercase; color:#4f7cb0; margin-bottom:10px;"><?php echo esc_html__('Password Reset', 'dracodesk'); ?></div>
              <h1 style="margin:0 0 22px; color:#10263e; font-size:25px; font-weight:800;"><?php echo esc_html__('Verification Code Required', 'dracodesk'); ?></h1>
              <?php if (trim((string)$customer_name) !== ''): ?>
                <h2 style="margin:0 0 14px; color:#1c2d42; font-size:17px; font-weight:700;"><?php echo esc_html__('Hello', 'dracodesk'); ?> {customer_name}</h2>
              <?php endif; ?>
              <p style="margin:0 0 6px;"><?php echo esc_html__('To continue resetting your password, please enter the following security code:', 'dracodesk'); ?></p>
              <div style="display:inline-block; background:#10263e; border-radius:10px; padding:24px 32px; margin:22px 0 6px;" dir="ltr">
                <div style="font-size:11px; font-weight:700; letter-spacing:3px; text-transform:uppercase; color:#8fa8c2; margin-bottom:12px;"><?php echo esc_html__('Security Code', 'dracodesk'); ?></div>
                <div style="font-family:'Courier New', Courier, monospace; font-size:32px; font-weight:700; letter-spacing:8px; padding-left:8px; color:#ffffff; line-height:1.2; direction:ltr; unicode-bidi:embed; white-space:nowrap;">{verification_code}</div>
              </div>
              <p style="margin:14px 0 0; color:#6b7a8e; font-size:13px; line-height:1.8;">
                <?php echo esc_html__('This code is valid for', 'dracodesk'); ?> <strong style="color:#1c2d42;">{code_expiry_minutes} <?php echo esc_html__('minutes', 'dracodesk'); ?></strong>
              </p>
              <p style="margin:18px 0 0; color:#6b7a8e; font-size:13px; line-height:1.8;">
                <?php echo esc_html__('If this request was not made by you, please contact our support team immediately', 'dracodesk'); ?>
                <?php if (trim((string)$support_email) !== ''): ?>: <a href="mailto:{support_email}" style="color:#4f7cb0; text-decoration:none; font-weight:700;">{support_email}</a>
                <?php endif; ?><?php if (trim((string)$support_phone) !== ''): ?> &nbsp;·&nbsp; <span style="color:#1c2d42; font-weight:700; unicode-bidi:plaintext;">{support_phone}</span><?php endif; ?>
              </p>
            </td>
            <td width="220" valign="top" style="background:#10263e; padding:34px 22px; text-align:right;">
              <div style="margin-bottom:24px; text-align:center;">
                <?php if ($header_type === 'site_name'): ?>
                  <div style="font-size:19px; font-weight:800; color:#ffffff; line-height:1.4; word-break:break-word; overflow-wrap:anywhere;">{site_name}</div>
                <?php else: ?>
                  <div style="background:#ffffff; border-radius:12px; padding:10px 12px; line-height:0; text-align:center;"><?php echo wp_kses($dracodesk_corp_logo_html, $dracodesk_corp_allowed_logo_html); ?></div>
                <?php endif; ?>
              </div>
              <div style="width:36px; height:2px; background:#c9a227; margin:0 0 18px 0; display:inline-block;"></div>
              <div style="color:#7d93ab; font-size:13px; line-height:1.8; margin-bottom:26px;"><?php echo esc_html__('Customer account services', 'dracodesk'); ?></div>
              <div style="border-right:2px solid #c9a227; padding-right:14px; color:#9fb2c7; font-size:12px; line-height:1.9;">
                <?php echo esc_html__('Account Security', 'dracodesk'); ?><br>
                <?php echo esc_html__('Verified Request', 'dracodesk'); ?>
              </div>
              <div style="margin-top:30px; padding-top:18px; border-top:1px solid #1d2c46; color:#5c7396; font-size:11px; line-height:1.7;">&copy; {current_year} {site_name}</div>
            </td>
            <?php endif; ?>
          </tr>
          <tr>
            <td colspan="2" style="background:#f5f8fc; padding:24px 34px; text-align:center; border-top:1px solid #e4ebf3;">
              <p style="margin:0 0 6px; color:#5b6b7f; font-size:13px;"><?php echo esc_html__('This email was sent to', 'dracodesk'); ?> <span style="color:#10263e; font-weight:600; unicode-bidi:plaintext;">{customer_email}</span></p>
              <p style="margin:0; color:#7d8da1; font-size:12px;">&copy; {current_year} {site_name}. <?php echo esc_html__('All rights reserved.', 'dracodesk'); ?></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>