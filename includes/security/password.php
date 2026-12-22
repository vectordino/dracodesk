<?php
if (!defined('ABSPATH')) { exit; }
function dracodesk_hash_password($plain){ return wp_hash_password($plain); }
function dracodesk_check_password($plain,$hash){ return wp_check_password($plain,$hash); }
