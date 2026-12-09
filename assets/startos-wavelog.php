<?php
/*
 * StartOS helper for Wavelog, mounted into the Wavelog image.
 *
 *   php startos-wavelog.php install   First start: does what upstream's web
 *                                     installer (install/) does, from the
 *                                     account the Create Admin Account action
 *                                     stored, so the installer never runs.
 *   php startos-wavelog.php reset     Sets a user's password (Reset Password
 *                                     action), with the hash format Wavelog's
 *                                     own login checks (password_hash).
 *   php startos-wavelog.php hash      Prints password_hash() of $WL_PASSWORD.
 *
 * Every mode prints one line of JSON: {"ok":true,...} or {"ok":false,"error":...},
 * and exits non-zero on failure. Paths are the image's; see Dockerfile upstream.
 */

const WEBROOT = '/var/www/html';
const CONFIG_DIR = WEBROOT . '/application/config/docker';

function out(array $data, int $code = 0): void {
	echo json_encode($data), "\n";
	exit($code);
}

function fail(string $message): void {
	out(['ok' => false, 'error' => $message], 1);
}

function env(string $name, bool $required = true): string {
	$value = getenv($name);
	if ($value === false || ($required && $value === '')) {
		if ($required) fail("missing environment variable $name");
		return '';
	}
	return $value;
}

function connect(): mysqli {
	mysqli_report(MYSQLI_REPORT_OFF);
	$deadline = time() + 120;
	while (true) {
		$db = @new mysqli(env('WL_DB_HOST'), env('WL_DB_USER'), env('WL_DB_PASSWORD'), env('WL_DB_NAME'), (int) env('WL_DB_PORT'));
		if (!$db->connect_errno) {
			$db->set_charset('utf8mb4');
			return $db;
		}
		if (time() >= $deadline) fail('could not connect to MariaDB: ' . $db->connect_error);
		sleep(2);
	}
}

// Same escaping upstream's installer applies to values it writes into PHP
// single-quoted strings (install/includes/core/core_class.php, _sanitize).
function php_quote(string $value): string {
	return str_replace("'", "\\'", str_replace('\\', '\\\\', $value));
}

function write_file(string $path, string $content): void {
	$tmp = $path . '.startos-tmp';
	if (file_put_contents($tmp, $content) === false || !rename($tmp, $path)) {
		fail("could not write $path");
	}
	chmod($path, 0664);
}

// Appended to config.php. Later assignments win, so these override the values
// upstream's template set above them. main.ts supplies the environment.
const STARTOS_BLOCK = <<<'PHP'

/*
|--------------------------------------------------------------------------
| StartOS
|--------------------------------------------------------------------------
| Set by the Wavelog package on StartOS. The values come from the package's
| actions (Set Primary URL, Callbook Lookup) through environment variables,
| so change them there: an edit here is overridden by this block.
*/
$config['base_url'] = getenv('WAVELOG_BASE_URL') ?: $config['base_url'];
$config['proxy_ips'] = getenv('WAVELOG_PROXY_IPS') ?: '';
// StartOS updates Wavelog by replacing the package; never prompt to self-update.
$config['disable_version_check'] = true;
$config['callbook'] = array_values(array_filter(explode(',', getenv('WAVELOG_CALLBOOK') ?: '')));
foreach (['qrz_username', 'qrz_password', 'hamqth_username', 'hamqth_password', 'qrzcq_username', 'qrzcq_password', 'qrzru_username', 'qrzru_password', 'qrzcall_token'] as $startos_key) {
	$config[$startos_key] = getenv('WAVELOG_' . strtoupper($startos_key)) ?: '';
}
unset($startos_key);
PHP;

function install(): void {
	$configPath = CONFIG_DIR . '/config.php';
	$databasePath = CONFIG_DIR . '/database.php';

	if (file_exists($configPath)) {
		out(['ok' => true, 'installed' => false, 'message' => 'already installed']);
	}

	$username = env('WL_USERNAME');
	$passwordHash = env('WL_PASSWORD_HASH');
	$email = env('WL_EMAIL');
	$callsign = strtoupper(env('WL_CALLSIGN'));
	$locator = strtoupper(env('WL_LOCATOR'));
	$city = env('WL_CITY');
	$dxcc = (int) env('WL_DXCC');
	$timezone = (int) env('WL_TIMEZONE');
	$firstname = env('WL_FIRSTNAME', false);
	$lastname = env('WL_LASTNAME', false);
	$language = env('WL_LANGUAGE');

	$db = connect();

	// A database that already holds Wavelog's tables (config files lost, data
	// kept) is left alone: re-running install.sql would drop every table.
	$existing = $db->query("SHOW TABLES LIKE 'users'");
	$hasTables = $existing && $existing->num_rows > 0;

	if (!$hasTables) {
		$sql = file_get_contents(WEBROOT . '/install/assets/install.sql');
		if ($sql === false) fail('could not read install/assets/install.sql');

		// The substitutions upstream's installer makes
		// (install/includes/core/database_class.php, create_tables).
		$sql = str_replace('%%FIRSTUSER_NAME%%', $db->real_escape_string($username), $sql);
		$sql = str_replace('%%FIRSTUSER_PASS%%', $db->real_escape_string($passwordHash), $sql);
		$sql = str_replace('%%FIRSTUSER_MAIL%%', $db->real_escape_string($email), $sql);
		$sql = str_replace('%%FIRSTUSER_CALL%%', $db->real_escape_string($callsign), $sql);
		$sql = str_replace('%%FIRSTUSER_LOCATOR%%', $db->real_escape_string($locator), $sql);
		$sql = str_replace('%%FIRSTUSER_FIRSTNAME%%', $db->real_escape_string($firstname), $sql);
		$sql = str_replace('%%FIRSTUSER_LASTNAME%%', $db->real_escape_string($lastname), $sql);
		$sql = str_replace('%%FIRSTUSER_TIMEZONE%%', (string) $timezone, $sql);
		$sql = str_replace('%%FIRSTUSER_DXCC%%', (string) $dxcc, $sql);
		$sql = str_replace('%%FIRSTUSER_CITY%%', $db->real_escape_string($city), $sql);
		$sql = str_replace('%%FIRSTUSER_USERLANGUAGE%%', $db->real_escape_string($language), $sql);

		mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
		try {
			$db->multi_query($sql);
			do {
				if ($result = $db->store_result()) $result->free();
			} while ($db->more_results() && $db->next_result());
		} catch (mysqli_sql_exception $e) {
			fail('creating the database tables failed: ' . $e->getMessage());
		}
		mysqli_report(MYSQLI_REPORT_OFF);
	}
	$db->close();

	// database.php from upstream's template (core_class.php, write_config).
	$database = file_get_contents(WEBROOT . '/install/config/database.php');
	if ($database === false) fail('could not read install/config/database.php');
	$database = str_replace('%HOSTNAME%', php_quote(env('WL_DB_HOST')), $database);
	$database = str_replace('%USERNAME%', php_quote(env('WL_DB_USER')), $database);
	$database = str_replace('%PASSWORD%', php_quote(env('WL_DB_PASSWORD')), $database);
	$database = str_replace('%DATABASE%', php_quote(env('WL_DB_NAME')), $database);
	write_file($databasePath, $database);

	// config.php from upstream's template (core_class.php, write_configfile).
	// Written last: its presence is what marks the install as done.
	$config = file_get_contents(WEBROOT . '/install/config/config.php');
	if ($config === false) fail('could not read install/config/config.php');
	$config = str_replace('%baselocator%', php_quote($locator), $config);
	$config = str_replace('%websiteurl%', '', $config);
	$config = str_replace('%directory%', '', $config);
	$config = str_replace('%callbook%', 'hamqth', $config);
	foreach (['qrz', 'hamqth', 'qrzcq', 'qrzru'] as $cb) {
		$config = str_replace("%{$cb}_username%", '', $config);
		$config = str_replace("%{$cb}_password%", '', $config);
	}
	$config = str_replace('%qrzcall_token%', '', $config);
	$config = str_replace('%encryptionkey%', uniqid(bin2hex(random_bytes(8)), false), $config);
	$config = str_replace("'%log_threshold%'", '0', $config);
	if (preg_match('/%[a-z_]+%/', $config, $m)) fail("config.php template has an unknown placeholder {$m[0]}");
	write_file($configPath, rtrim($config) . "\n" . STARTOS_BLOCK . "\n");

	out(['ok' => true, 'installed' => true, 'tables_created' => !$hasTables]);
}

function reset_password(): void {
	$username = env('WL_USERNAME');
	$hash = password_hash(env('WL_PASSWORD'), PASSWORD_DEFAULT);
	$db = connect();
	$found = $db->prepare('SELECT COUNT(*) FROM users WHERE user_name = ?');
	$found->bind_param('s', $username);
	$found->execute();
	if ((int) $found->get_result()->fetch_row()[0] === 0) out(['ok' => false, 'error' => 'no-such-user'], 2);
	$stmt = $db->prepare('UPDATE users SET user_password = ? WHERE user_name = ?');
	if (!$stmt) fail('could not prepare the update: ' . $db->error);
	$stmt->bind_param('ss', $hash, $username);
	if (!$stmt->execute()) fail('could not update the password: ' . $stmt->error);
	out(['ok' => true]);
}

switch ($argv[1] ?? '') {
	case 'install':
		install();
	case 'reset':
		reset_password();
	case 'hash':
		out(['ok' => true, 'hash' => password_hash(env('WL_PASSWORD'), PASSWORD_DEFAULT)]);
	default:
		fail('usage: php startos-wavelog.php install|reset|hash');
}
