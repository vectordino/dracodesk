<?php
if (!defined('ABSPATH')) { exit; }

/**
 * Consent acceptance evidence.
 *
 * The `consent_accepted` flag arrives on `POST /dracodesk/v1/register`; without
 * this record, a 200 would leave no answer to "did this customer agree, to which
 * text, and when".
 *
 * WHERE THE RECORD LIVES, and why it is here rather than in the add-on. The
 * storage decision was usermeta, and usermeta is a transport, not a capability:
 * `wp_update_user()` is not something a plugin can charge for. Explicit consent
 * — a checkbox the customer must actually tick — is a free capability too, so
 * there is no paid module behind it any more. Three arguments put the *record*
 * on this side of the line:
 *
 *   1. Free customers accept the free terms. If the write lived only in the
 *      add-on, every free install would have zero consent evidence: a compliance
 *      hole in the free product, not a feature to sell.
 *   2. This file must be able to answer "did this user accept our terms?"
 *      without asking the add-on — the same rule the other free-tier decisions
 *      follow. If the read had to call the provider, the provider could lie about
 *      the free terms, and every record would vanish
 *      the moment the add-on is switched off.
 *   3. Consent is evidence and evidence outlives the relationship. When the
 *      add-on is deactivated the free tier still owes the merchant a proof; and
 *      `wp_delete_user()` on an erasure request destroys every user_meta row,
 *      which is why `dracodesk_consent_ledger_append()` exists below.
 *
 * SHAPE. One user_meta row, `dracodesk_consent`, holding a map of records keyed
 * by "<scope>@<version>". Keying by the fingerprint of the terms themselves buys
 * three things at once: re-consent becomes a single isset() against the version
 * in force today, the previous versions stay as history for an auditor, and two
 * scopes can never collide even when the merchant configured the same terms for
 * both (the scope name is part of the fingerprint).
 *
 * The version is a hash of what was actually presented — mode, policy type, both
 * URLs, agreement text, and the scope name — not a counter. A counter would need
 * a setting, a migration, and a manual bump the merchant forgets; a fingerprint
 * re-consents automatically the moment the merchant edits a terms URL, which is
 * the moment it stops being true.
 *
 * `consent_enabled` is deliberately NOT part of the fingerprint: switching
 * consent off and on again does not change the terms, so the acceptance the user
 * already gave still covers them.
 *
 * The rule that requires acceptance is `mode !== 'implicit'`, not
 * `mode === 'explicit'`. That direction is the whole point: 'implicit' is the one
 * mode the free core owns and the only one that needs no interaction, so any
 * future type an add-on publishes through `dracodesk_consent_types` is
 * enforced by default instead of slipping past a check that only knows today's
 * two names.
 */

if (!defined('DRACODESK_CONSENT_META_KEY')) { define('DRACODESK_CONSENT_META_KEY', 'dracodesk_consent'); }
if (!defined('DRACODESK_CONSENT_LEDGER_KEY')) { define('DRACODESK_CONSENT_LEDGER_KEY', 'dracodesk_consent_ledger'); }
/** Records kept per scope. Bounds usermeta when a merchant edits a terms URL often. */
if (!defined('DRACODESK_CONSENT_PER_SCOPE_MAX')) { define('DRACODESK_CONSENT_PER_SCOPE_MAX', 12); }
/** Anonymised records kept for erased accounts. Non-autoloaded, hard-capped. */
if (!defined('DRACODESK_CONSENT_LEDGER_MAX')) { define('DRACODESK_CONSENT_LEDGER_MAX', 200); }
if (!defined('DRACODESK_CONSENT_URL_MAX')) { define('DRACODESK_CONSENT_URL_MAX', 200); }
if (!defined('DRACODESK_CONSENT_AGENT_MAX')) { define('DRACODESK_CONSENT_AGENT_MAX', 200); }
if (!defined('DRACODESK_CONSENT_IP_MAX')) { define('DRACODESK_CONSENT_IP_MAX', 45); }

/**
 * The scopes a consent record may be filed under. 'core' is the free tier's own
 * bundle and is never dropped; an add-on may publish its own through the seam.
 * A scope name is not a consent *type* — types are modes of asking
 * ('implicit'/'explicit'), scopes are which bundle was accepted — so this is a
 * separate list from `dracodesk_extension_consent_types()`.
 */
function dracodesk_consent_scopes(){
  return dracodesk_extension_option_list(array('core'), 'dracodesk_extension_consent_scopes');
}

/**
 * The terms in force right now, as one normalised array. Everything downstream —
 * the fingerprint, the record body and the acceptance rule — reads from here, so
 * there is exactly one place that knows how a consent setting is interpreted.
 *
 * `mode` is kept as the raw slug rather than collapsed to a boolean, because the
 * rule "needs acceptance unless implicit" must hold for types this file has
 * never heard of. `dracodesk_auth_get_settings()` has already narrowed the
 * value to a published type by the time we see it.
 *
 * @param array|null $st Settings array; read from the option when omitted.
 * @return array
 */
function dracodesk_consent_snapshot($st = null){
  if (!is_array($st) || empty($st)){
    $st = function_exists('dracodesk_auth_get_settings') ? dracodesk_auth_get_settings() : array();
  }
  if (!is_array($st)) $st = array();

  $mode = isset($st['consent_type']) ? strtolower(trim((string)$st['consent_type'])) : 'implicit';
  if ($mode === '' || $mode === '0') $mode = 'implicit';

  $policy = isset($st['consent_policy_type']) ? (string)$st['consent_policy_type'] : 'both';
  if (!in_array($policy, array('terms','privacy','both'), true)) $policy = 'both';

  $agreement = isset($st['consent_agreement_text']) ? (string)$st['consent_agreement_text'] : 'by_creating_account_you_accept';
  if (!in_array($agreement, array('by_registering_you_agree','by_creating_account_you_accept','continuing_means_your_consent'), true)){
    $agreement = 'by_creating_account_you_accept';
  }

  return array(
    'enabled'   => isset($st['consent_enabled']) ? ((int)$st['consent_enabled'] ? 1 : 0) : 0,
    'mode'      => $mode,
    'policy'    => $policy,
    'terms'     => substr(esc_url_raw((string)(isset($st['consent_terms_url']) ? $st['consent_terms_url'] : '')), 0, DRACODESK_CONSENT_URL_MAX),
    'privacy'   => substr(esc_url_raw((string)(isset($st['consent_privacy_url']) ? $st['consent_privacy_url'] : '')), 0, DRACODESK_CONSENT_URL_MAX),
    'agreement' => $agreement,
  );
}

/**
 * Fingerprint of "the terms this acceptance covers". The scope is part of it, so
 * the same configured terms filed under two scopes produce two records instead of
 * one overwriting the other.
 *
 * @param string $scope Scope name.
 * @param array  $snap  Snapshot from dracodesk_consent_snapshot().
 * @return string 16 hex chars.
 */
function dracodesk_consent_version($scope, $snap){
  $fingerprint = implode('|', array(
    (string)$scope,
    (string)$snap['mode'],
    (string)$snap['policy'],
    (string)$snap['terms'],
    (string)$snap['privacy'],
    (string)$snap['agreement'],
  ));
  return substr(hash('sha256', $fingerprint), 0, 16);
}

/**
 * Normalise one stored/authored record. Returns an empty array for anything that
 * is not a record, and the caller drops those: a corrupt row must cost the record,
 * never the whole map.
 *
 * Length caps are not decoration. A user_meta value is attacker-adjacent data —
 * it can arrive from an import or a bad migration — and every field here ends up
 * in an admin export one day, so each one is bounded at write time rather than
 * trusted later.
 */
function dracodesk_consent_normalize_record($raw){
  if (!is_array($raw)) return array();

  $scope = isset($raw['scope']) ? strtolower(trim((string)$raw['scope'])) : '';
  $scope = preg_replace('/[^a-z0-9_\-]/', '', $scope);
  if ($scope === '') return array();

  $version = isset($raw['version']) ? strtolower((string)$raw['version']) : '';
  $version = preg_replace('/[^a-f0-9]/', '', $version);
  if ($version === '') return array();

  $mode = isset($raw['mode']) ? strtolower(trim((string)$raw['mode'])) : 'implicit';
  if ($mode === '' || $mode === '0') $mode = 'implicit';

  $policy = isset($raw['policy']) ? (string)$raw['policy'] : 'both';
  if (!in_array($policy, array('terms','privacy','both'), true)) $policy = 'both';

  $agreement = isset($raw['agreement']) ? (string)$raw['agreement'] : '';
  if (!in_array($agreement, array('by_registering_you_agree','by_creating_account_you_accept','continuing_means_your_consent'), true)) $agreement = '';

  $ip = isset($raw['ip']) ? substr(trim((string)$raw['ip']), 0, DRACODESK_CONSENT_IP_MAX) : '';
  $agent = isset($raw['agent']) ? substr(trim((string)$raw['agent']), 0, DRACODESK_CONSENT_AGENT_MAX) : '';

  return array(
    'scope'     => $scope,
    'version'   => $version,
    'mode'      => $mode,
    'policy'    => $policy,
    'terms'     => substr(esc_url_raw((string)(isset($raw['terms']) ? $raw['terms'] : '')), 0, DRACODESK_CONSENT_URL_MAX),
    'privacy'   => substr(esc_url_raw((string)(isset($raw['privacy']) ? $raw['privacy'] : '')), 0, DRACODESK_CONSENT_URL_MAX),
    'agreement' => $agreement,
    'at'        => isset($raw['at']) ? max(0, (int)$raw['at']) : 0,
    'ip'        => $ip,
    'agent'     => $agent,
    // Only ledger entries carry this. It is part of the normalised shape rather
    // than a passthrough, because the ledger re-normalises on every read: a field
    // the normaliser drops would be written once and then silently vanish, which
    // is exactly how a "when did we anonymise this?" audit field dies.
    'anonymised_at' => isset($raw['anonymised_at']) ? max(0, (int)$raw['anonymised_at']) : 0,
  );
}

/**
 * Read every consent record for a user, re-keyed from the record body rather than
 * from the stored key. Trusting the key would let a malformed row shadow a real
 * one; two rows that normalise to the same body simply collapse to one.
 *
 * @param int $user_id
 * @return array Map of "<scope>@<version>" => record.
 */
function dracodesk_consent_records($user_id){
  $user_id = (int)$user_id;
  if ($user_id <= 0) return array();
  $raw = get_user_meta($user_id, DRACODESK_CONSENT_META_KEY, true);
  if (!is_array($raw)) return array();
  $out = array();
  foreach ($raw as $rec){
    $n = dracodesk_consent_normalize_record($rec);
    if (empty($n)) continue;
    $out[$n['scope'] . '@' . $n['version']] = $n;
  }
  return $out;
}

/** Keep the newest N records per scope so the meta row cannot grow unbounded. */
function dracodesk_consent_cap($records){
  $by_scope = array();
  foreach ((array)$records as $rec){
    $n = dracodesk_consent_normalize_record($rec);
    if (empty($n)) continue;
    $by_scope[$n['scope']][] = $n;
  }
  $out = array();
  foreach ($by_scope as $scope => $list){
    usort($list, function($a, $b){
      if ($a['at'] === $b['at']) return strcmp($b['version'], $a['version']);
      return ($a['at'] < $b['at']) ? 1 : -1;
    });
    foreach (array_slice($list, 0, DRACODESK_CONSENT_PER_SCOPE_MAX) as $n){
      $out[$n['scope'] . '@' . $n['version']] = $n;
    }
  }
  return $out;
}

/**
 * File one acceptance.
 *
 * Refuses when consent is disabled: nothing was presented, so there is nothing
 * to record, and a record written from an unasked prompt is worse than none.
 * Refuses an unpublished scope: a scope is a claim about which bundle was
 * accepted, and letting any caller invent one would make the record forgeable.
 *
 * @param int    $user_id
 * @param string $scope
 * @param array  $args  Optional 'ip', 'agent', 'settings'.
 * @return array{ok:bool,error:string,scope?:string,version?:string}
 */
function dracodesk_consent_record($user_id, $scope, $args = array()){
  $user_id = (int)$user_id;
  if ($user_id <= 0) return array('ok'=>false,'error'=>'invalid_user');

  $scope = strtolower(trim((string)$scope));
  if ($scope === '' || !in_array($scope, dracodesk_consent_scopes(), true)){
    return array('ok'=>false,'error'=>'unknown_scope');
  }

  $snap = dracodesk_consent_snapshot(isset($args['settings']) ? $args['settings'] : null);
  if (!$snap['enabled']) return array('ok'=>false,'error'=>'consent_disabled');

  $ip = isset($args['ip']) ? (string)$args['ip'] : '';
  if ($ip === '' && function_exists('dracodesk_get_request_ip')) $ip = (string)dracodesk_get_request_ip();
  $agent = isset($args['agent']) ? (string)$args['agent'] : '';
  if ($agent === '' && isset($_SERVER['HTTP_USER_AGENT'])) $agent = sanitize_text_field(wp_unslash($_SERVER['HTTP_USER_AGENT']));

  $rec = dracodesk_consent_normalize_record(array(
    'scope'     => $scope,
    'version'   => dracodesk_consent_version($scope, $snap),
    'mode'      => $snap['mode'],
    'policy'    => $snap['policy'],
    'terms'     => $snap['terms'],
    'privacy'   => $snap['privacy'],
    'agreement' => $snap['agreement'],
    'at'        => isset($args['at']) ? (int)$args['at'] : time(),
    'ip'        => $ip,
    'agent'     => $agent,
  ));
  if (empty($rec)) return array('ok'=>false,'error'=>'invalid_record');

  $records = dracodesk_consent_cap(dracodesk_consent_records($user_id) + array($rec['scope'] . '@' . $rec['version'] => $rec));
  update_user_meta($user_id, DRACODESK_CONSENT_META_KEY, $records);

  return array('ok'=>true,'error'=>'','scope'=>$rec['scope'],'version'=>$rec['version'],'at'=>$rec['at']);
}

/**
 * File the acceptance under every published scope.
 *
 * Looping here rather than in the caller is what keeps the add-on's scope from
 * being decorative: the module only has to publish the name, and the free side
 * writes it. A deactivated add-on publishes nothing, so no empty record appears.
 *
 * @return array List of "<scope>@<version>" actually written.
 */
function dracodesk_consent_record_scopes($user_id, $args = array()){
  $written = array();
  foreach (dracodesk_consent_scopes() as $scope){
    $r = dracodesk_consent_record($user_id, $scope, $args);
    if (!empty($r['ok'])) $written[] = $r['scope'] . '@' . $r['version'];
  }
  return $written;
}

/** The record covering the terms in force, or an empty array. */
function dracodesk_consent_current($user_id, $scope, $st = null){
  $scope = strtolower(trim((string)$scope));
  if ($scope === '') return array();
  $snap = dracodesk_consent_snapshot($st);
  $records = dracodesk_consent_records($user_id);
  $key = $scope . '@' . dracodesk_consent_version($scope, $snap);
  return isset($records[$key]) ? $records[$key] : array();
}

/**
 * The acceptance rule, in one function, so the REST surface and every later
 * consumer cannot disagree about it. Returns the REST error code that blocks
 * registration, or '' when registration may proceed.
 *
 * @param array $st       Settings array.
 * @param mixed $accepted The request's consent flag.
 */
function dracodesk_consent_registration_error($st, $accepted){
  $snap = dracodesk_consent_snapshot($st);
  if (!$snap['enabled']) return '';
  if ($snap['mode'] === 'implicit') return '';
  return ((int)$accepted > 0) ? '' : 'consent_required';
}

/**
 * Does this user still owe an acceptance for the terms as they stand?
 *
 * False whenever consent is switched off: nothing is being asked, so nothing is
 * owed. Enforcement of a re-consent demand is deliberately NOT done here — it
 * locks paying customers out of their accounts, which is the merchant's call and
 * needs a screen. This is the query that decision would read.
 */
function dracodesk_consent_needs_reconsent($user_id, $scope = ''){
  $user_id = (int)$user_id;
  if ($user_id <= 0) return false;
  $snap = dracodesk_consent_snapshot(null);
  if (!$snap['enabled']) return false;
  $scopes = ($scope === '') ? dracodesk_consent_scopes() : array(strtolower(trim((string)$scope)));
  foreach ($scopes as $s){
    if (!in_array($s, dracodesk_consent_scopes(), true)) continue;
    if (empty(dracodesk_consent_current($user_id, $s, null))) return true;
  }
  return false;
}

/**
 * The anonymised ledger for accounts that no longer exist.
 *
 * `wp_delete_user()` removes every user_meta row, so on an erasure request the
 * consent evidence dies with the account — while the obligation to *demonstrate*
 * consent survives it. Anonymising first (no IP, no user agent, no identity)
 * keeps the retention on the lawful side of the erasure itself: what is kept is
 * the fact, the time and the fingerprint of the text, not the person.
 *
 * Non-autoloaded and hard-capped: this is a safety net for evidence, not an
 * analytics store, and a real audit log belongs in a table when it is needed.
 */
function dracodesk_consent_ledger(){
  $raw = get_option(DRACODESK_CONSENT_LEDGER_KEY, array());
  if (!is_array($raw)) return array();
  $list = isset($raw['records']) && is_array($raw['records']) ? $raw['records'] : array();
  $out = array();
  foreach ($list as $rec){
    $n = dracodesk_consent_normalize_record($rec);
    if (empty($n)) continue;
    $out[] = $n;
  }
  return $out;
}

/** Strip the personal fields from a record, keeping the proof. */
function dracodesk_consent_anonymize_record($rec, $at = 0){
  $n = dracodesk_consent_normalize_record($rec);
  if (empty($n)) return array();
  $n['ip'] = '';
  $n['agent'] = '';
  $n['anonymised_at'] = $at > 0 ? (int)$at : time();
  return $n;
}

/**
 * Append a user's consent records to the ledger, oldest-first, then drop the
 * overflow. Called from the erasure flow immediately before the user is deleted.
 *
 * @param int   $user_id
 * @param int   $at       Timestamp to stamp the anonymisation with.
 * @return int  Number of records appended.
 */
function dracodesk_consent_ledger_append($user_id, $at = 0){
  $records = dracodesk_consent_records($user_id);
  if (empty($records)) return 0;

  $list = dracodesk_consent_ledger();
  $appended = 0;
  foreach ($records as $rec){
    $an = dracodesk_consent_anonymize_record($rec, $at);
    if (empty($an)) continue;
    $list[] = $an;
    $appended++;
  }
  while (count($list) > DRACODESK_CONSENT_LEDGER_MAX){ array_shift($list); }
  update_option(DRACODESK_CONSENT_LEDGER_KEY, array('v'=>1,'records'=>$list), false);
  return $appended;
}
