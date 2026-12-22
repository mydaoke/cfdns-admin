<?php
declare(strict_types=1);

/**
 * Cloudflare DNS 管理后台（单文件版）
 * 文件：html/cfdns.php
 * 配置：同目录 .cfdns-config.php（需 PHP 进程可写）
 */

error_reporting(E_ALL);
ini_set('display_errors', '0');
ini_set('log_errors', '1');

const CF_API = 'https://api.cloudflare.com/client/v4';
const CONFIG_FILE = __DIR__ . '/.cfdns-config.php';
const CFG_PREFIX = "<?php http_response_code(404); exit; ?>\n";
const ALLOWED_TYPES = ['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'NS', 'PTR', 'SRV', 'CAA'];
const PROXY_TYPES = ['A', 'AAAA', 'CNAME'];

ini_set('session.use_strict_mode', '1');
session_name('cfdns_sid');
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'httponly' => true,
    'samesite' => 'Lax',
    'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
]);
session_start();

if (empty($_SESSION['csrf'])) {
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
}

$rawInput = file_get_contents('php://input');
$INPUT = [];
if (is_string($rawInput) && $rawInput !== '') {
    $decoded = json_decode($rawInput, true);
    if (is_array($decoded)) {
        $INPUT = $decoded;
    }
}
if (!empty($_POST)) {
    $INPUT = array_merge($_POST, $INPUT);
}
$ACTION = (string)($INPUT['action'] ?? $_GET['action'] ?? '');

$rawLang = strtolower(trim((string)($INPUT['lang'] ?? ($_COOKIE['cfdns_lang'] ?? 'zh'))));
$LANG = ($rawLang === 'en') ? 'en' : 'zh';

function t(string $zh, string $en): string
{
    global $LANG;
    return $LANG === 'en' ? $en : $zh;
}

/* ---------- 基础工具 ---------- */

function in(string $key, mixed $default = null): mixed
{
    global $INPUT;
    return $INPUT[$key] ?? $default;
}

function json_out(array $data, int $httpCode = 200): never
{
    http_response_code($httpCode);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(string $msg, int $httpCode = 400): never
{
    throw new RuntimeException($msg, $httpCode);
}

function accounts_get(array $cfg): array
{
    $list = [];
    $accounts = $cfg['accounts'] ?? [];
    if (!is_array($accounts)) {
        return $list;
    }
    foreach ($accounts as $a) {
        if (!is_array($a)) {
            continue;
        }
        $id = trim((string)($a['id'] ?? ''));
        $token = trim((string)($a['token'] ?? ''));
        if ($id === '' || $token === '') {
            continue;
        }
        $name = trim((string)($a['name'] ?? ''));
        if ($name === '') {
            $name = t('未命名账号', 'Unnamed account');
        }
        $list[] = [
            'id' => $id,
            'name' => $name,
            'token' => $token,
            'created_at' => (string)($a['created_at'] ?? ''),
            'token_updated' => (string)($a['token_updated'] ?? ''),
        ];
    }
    return $list;
}

function active_account_id(array $cfg): string
{
    $list = accounts_get($cfg);
    if (!$list) {
        return '';
    }
    $active = (string)($cfg['active_account'] ?? '');
    foreach ($list as $a) {
        if ($a['id'] === $active) {
            return $active;
        }
    }
    return $list[0]['id'];
}

function cfg_write_raw(array $cfg): bool
{
    $json = json_encode($cfg, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    $data = CFG_PREFIX . $json . "\n";
    $ok = @file_put_contents(CONFIG_FILE, $data, LOCK_EX) !== false;
    if ($ok) {
        @chmod(CONFIG_FILE, 0600);
    }
    return $ok;
}

function cfg_load(): array
{
    if (!is_file(CONFIG_FILE)) {
        return [];
    }
    $raw = @file_get_contents(CONFIG_FILE);
    if (!is_string($raw) || $raw === '') {
        return [];
    }
    $pos = strpos($raw, '?>');
    $json = $pos === false ? $raw : substr($raw, $pos + 2);
    $cfg = json_decode(trim($json), true);
    if (!is_array($cfg)) {
        return [];
    }
    if (!isset($cfg['accounts']) || !is_array($cfg['accounts'])) {
        $cfg['accounts'] = [];
    }
    // 兼容旧版单 token 配置：自动迁移成一个账号
    $legacy = trim((string)($cfg['token'] ?? ''));
    if ($legacy !== '' && !accounts_get($cfg)) {
        $now = date('c');
        $id = bin2hex(random_bytes(16));
        $cfg['accounts'][] = [
            'id' => $id,
            'name' => t('默认账号', 'Default account'),
            'token' => $legacy,
            'created_at' => (string)($cfg['created_at'] ?? $now),
            'token_updated' => (string)($cfg['token_updated'] ?? ($cfg['created_at'] ?? $now)),
        ];
        $cfg['active_account'] = $id;
        unset($cfg['token']);
        cfg_write_raw($cfg);
    }
    $list = accounts_get($cfg);
    $active = (string)($cfg['active_account'] ?? '');
    $found = false;
    foreach ($list as $a) {
        if ($a['id'] === $active) {
            $found = true;
            break;
        }
    }
    if (!$found) {
        $cfg['active_account'] = $list[0]['id'] ?? '';
    }
    return $cfg;
}

function cfg_save(array $cfg): void
{
    if (!cfg_write_raw($cfg)) {
        fail(t('无法写入配置文件 ', 'Cannot write config file ') . basename(CONFIG_FILE) . t('，请确认 html 目录对 PHP 进程可写', ', make sure the html directory is writable by PHP'), 500);
    }
}

function check_csrf(): void
{
    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? ($_POST['csrf'] ?? '');
    if (!is_string($sent) || $sent === '' || empty($_SESSION['csrf']) || !hash_equals((string)$_SESSION['csrf'], $sent)) {
        fail(t('CSRF 校验失败，请刷新页面后重试', 'CSRF check failed, please refresh and try again'), 403);
    }
}

function require_login(): void
{
    if (empty($_SESSION['auth'])) {
        fail(t('未登录或会话已过期，请重新登录', 'Not signed in or session expired, please sign in again'), 401);
    }
}

function require_token(): string
{
    $cfg = cfg_load();
    $list = accounts_get($cfg);
    $active = active_account_id($cfg);
    foreach ($list as $a) {
        if ($a['id'] === $active) {
            return $a['token'];
        }
    }
    fail(t('尚未配置 Cloudflare 账号，请先在「账号管理」中添加', 'No Cloudflare account configured. Add one in Account Manager first.'), 412);
}

function ends_with(string $haystack, string $needle): bool
{
    if ($needle === '') {
        return true;
    }
    $len = strlen($needle);
    return strlen($haystack) >= $len && substr($haystack, -$len) === $needle;
}

function valid_id(mixed $v): string
{
    $id = trim((string)$v);
    if (!preg_match('/^[0-9a-fA-F]{32}$/', $id)) {
        fail(t('参数错误：非法 ID', 'Invalid parameter: bad ID'), 400);
    }
    return $id;
}

/* ---------- Cloudflare API ---------- */

function cf_api(string $method, string $path, ?array $body = null, array $query = [], ?string $token = null): array
{
    $token = $token ?? require_token();
    $url = CF_API . $path;
    if ($query) {
        $url .= '?' . http_build_query($query, '', '&', PHP_QUERY_RFC3986);
    }

    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_HTTPHEADER => [
            'Authorization: Bearer ' . $token,
            'Content-Type: application/json',
            'Accept: application/json',
            'User-Agent: Cloudflare-DNS-Manager/1.0',
        ],
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
    ]);
    if ($body !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }
    $raw = curl_exec($ch);
    $err = curl_error($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($raw === false) {
        fail(t('请求 Cloudflare 失败：', 'Cloudflare request failed: ') . $err, 502);
    }
    $data = json_decode((string)$raw, true);
    if (!is_array($data)) {
        fail(t('Cloudflare 返回异常（HTTP ', 'Cloudflare returned an invalid response (HTTP ') . $httpCode . t('）', ')'), 502);
    }
    if (empty($data['success'])) {
        $msgs = [];
        foreach (($data['errors'] ?? []) as $e) {
            $m = (string)($e['message'] ?? '未知错误');
            if (isset($e['code'])) {
                $m .= ' [' . $e['code'] . ']';
            }
            $msgs[] = $m;
        }
        fail('Cloudflare: ' . implode(t('；', '; '), $msgs ?: [t('请求失败', 'request failed')]), 400);
    }
    return $data;
}

function zone_name(string $zoneId): string
{
    if (!empty($_SESSION['zone_names'][$zoneId])) {
        return (string)$_SESSION['zone_names'][$zoneId];
    }
    $r = cf_api('GET', '/zones/' . $zoneId);
    $name = (string)($r['result']['name'] ?? '');
    if ($name === '') {
        fail(t('无法获取该域名的信息', 'Unable to get zone information'), 400);
    }
    $_SESSION['zone_names'][$zoneId] = $name;
    return $name;
}

function map_record(array $r): array
{
    $type = (string)($r['type'] ?? '');
    $content = (string)($r['content'] ?? '');
    $data = $r['data'] ?? null;
    if ($content === '' && is_array($data)) {
        if ($type === 'CAA') {
            $content = trim(($data['flags'] ?? 0) . ' ' . ($data['tag'] ?? '') . ' ' . ($data['value'] ?? ''));
        } elseif ($type === 'SRV') {
            $content = trim(($data['priority'] ?? 0) . ' ' . ($data['weight'] ?? 0) . ' ' . ($data['port'] ?? 0) . ' ' . ($data['target'] ?? ''));
        }
    }
    return [
        'id' => (string)($r['id'] ?? ''),
        'type' => $type,
        'name' => (string)($r['name'] ?? ''),
        'content' => $content,
        'ttl' => (int)($r['ttl'] ?? 1),
        'proxied' => !empty($r['proxied']),
        'priority' => isset($r['priority']) ? (int)$r['priority'] : null,
        'comment' => (string)($r['comment'] ?? ''),
    ];
}

function build_payload(array $in, string $zoneName): array
{
    $type = strtoupper(trim((string)($in['type'] ?? '')));
    if (!in_array($type, ALLOWED_TYPES, true)) {
        fail(t('不支持的记录类型', 'Unsupported record type'), 400);
    }
    $rawName = trim((string)($in['name'] ?? ''));
    if ($rawName === '') {
        fail(t('请填写记录名称', 'Please enter a record name'), 400);
    }
    $zoneLower = strtolower($zoneName);
    $nameLower = strtolower($rawName);
    if ($rawName === '@') {
        $rawName = $zoneName;
    } elseif ($nameLower !== $zoneLower && !ends_with($nameLower, '.' . $zoneLower)) {
        if (strpos($nameLower, '.') === false || ($nameLower[0] ?? '') === '_') {
            $rawName .= '.' . $zoneName;
        }
    }
    $rawName = rtrim($rawName, '.');

    $content = trim((string)($in['content'] ?? ''));
    if ($content === '') {
        fail(t('请填写记录内容', 'Please enter record content'), 400);
    }
    $ttl = (int)($in['ttl'] ?? 1);
    if ($ttl !== 1 && ($ttl < 60 || $ttl > 86400)) {
        fail(t('TTL 需为 1（自动）或 60-86400 秒', 'TTL must be 1 (Auto) or 60-86400 seconds'), 400);
    }
    $proxied = !empty($in['proxied']) && in_array($type, PROXY_TYPES, true);

    $payload = ['type' => $type, 'name' => $rawName, 'ttl' => $ttl];
    if (in_array($type, PROXY_TYPES, true)) {
        $payload['proxied'] = $proxied;
    }

    if ($type === 'MX') {
        $prioRaw = $in['priority'] ?? null;
        if ($prioRaw === null || $prioRaw === '' || !is_numeric($prioRaw)) {
            fail(t('MX 记录需要填写优先级（0-65535）', 'MX records require a priority (0-65535)'), 400);
        }
        $prio = (int)$prioRaw;
        if ($prio < 0 || $prio > 65535) {
            fail(t('MX 优先级需在 0-65535 之间', 'MX priority must be between 0 and 65535'), 400);
        }
        $payload['content'] = $content;
        $payload['priority'] = $prio;
    } elseif ($type === 'CAA') {
        $parts = preg_split('/\s+/', $content);
        if (!is_array($parts) || count($parts) < 3 || !is_numeric($parts[0])) {
            fail(t('CAA 内容格式应为：flags tag value，例如 0 issue letsencrypt.org', 'CAA content must be: flags tag value, e.g. 0 issue letsencrypt.org'), 400);
        }
        $payload['data'] = [
            'flags' => (int)$parts[0],
            'tag' => $parts[1],
            'value' => implode(' ', array_slice($parts, 2)),
        ];
    } elseif ($type === 'SRV') {
        $parts = preg_split('/\s+/', $content);
        if (!is_array($parts) || count($parts) < 4 || !ctype_digit($parts[0]) || !ctype_digit($parts[1]) || !ctype_digit($parts[2])) {
            fail(t('SRV 内容格式应为：优先级 权重 端口 目标，例如 10 5 8080 example.com', 'SRV content must be: priority weight port target, e.g. 10 5 8080 example.com'), 400);
        }
        $labels = explode('.', $rawName);
        if (count($labels) < 3 || $labels[0] === '' || $labels[0][0] !== '_' || $labels[1] === '' || $labels[1][0] !== '_') {
            fail(t('SRV 记录名称需形如 _service._proto.主机，例如 _http._tcp.example.com', 'SRV name must look like _service._proto.host, e.g. _http._tcp.example.com'), 400);
        }
        $service = array_shift($labels);
        $proto = array_shift($labels);
        $base = implode('.', $labels);
        $payload['data'] = [
            'service' => $service,
            'proto' => $proto,
            'name' => $base,
            'priority' => (int)$parts[0],
            'weight' => (int)$parts[1],
            'port' => (int)$parts[2],
            'target' => implode(' ', array_slice($parts, 3)),
        ];
    } else {
        $payload['content'] = $content;
    }

    return $payload;
}

/* ---------- 操作 ---------- */

function action_setup(): void
{
    $cfg = cfg_load();
    if (!empty($cfg['password_hash'])) {
        fail(t('系统已初始化，请直接登录', 'Already initialized, please sign in'), 400);
    }
    check_csrf();
    $password = (string)in('password', '');
    if (strlen($password) < 6) {
        fail(t('管理密码至少 6 位', 'Admin password must be at least 6 characters'), 400);
    }
    $token = trim((string)in('token', ''));
    $accounts = [];
    $active = '';
    if ($token !== '') {
        cf_api('GET', '/zones', null, ['per_page' => 1], $token);
        $now = date('c');
        $id = bin2hex(random_bytes(16));
        $accounts[] = [
            'id' => $id,
            'name' => t('默认账号', 'Default account'),
            'token' => $token,
            'created_at' => $now,
            'token_updated' => $now,
        ];
        $active = $id;
    }
    $cfg = [
        'password_hash' => password_hash($password, PASSWORD_DEFAULT),
        'accounts' => $accounts,
        'active_account' => $active,
        'created_at' => date('c'),
    ];
    cfg_save($cfg);
    session_regenerate_id(true);
    $_SESSION['auth'] = true;
    json_out(['ok' => true]);
}

function action_login(): void
{
    $cfg = cfg_load();
    $hash = (string)($cfg['password_hash'] ?? '');
    if ($hash === '') {
        fail(t('系统尚未初始化', 'System is not initialized yet'), 400);
    }
    check_csrf();
    $password = (string)in('password', '');
    if (!password_verify($password, $hash)) {
        usleep(400000);
        fail(t('密码错误', 'Wrong password'), 401);
    }
    session_regenerate_id(true);
    $_SESSION['auth'] = true;
    json_out(['ok' => true]);
}

function action_logout(): void
{
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
    }
    session_destroy();
    json_out(['ok' => true]);
}

function action_change_password(): void
{
    $cfg = cfg_load();
    $current = (string)in('current', '');
    $new = (string)in('new_password', '');
    if (!password_verify($current, (string)($cfg['password_hash'] ?? ''))) {
        fail(t('当前密码错误', 'Current password is wrong'), 400);
    }
    if (strlen($new) < 6) {
        fail(t('新密码至少 6 位', 'New password must be at least 6 characters'), 400);
    }
    $cfg['password_hash'] = password_hash($new, PASSWORD_DEFAULT);
    cfg_save($cfg);
    session_regenerate_id(true);
    json_out(['ok' => true]);
}

function action_zones(): void
{
    $zones = [];
    $page = 1;
    for ($i = 0; $i < 20; $i++) {
        $r = cf_api('GET', '/zones', null, ['per_page' => 50, 'page' => $page]);
        foreach (($r['result'] ?? []) as $z) {
            $zones[] = [
                'id' => (string)($z['id'] ?? ''),
                'name' => (string)($z['name'] ?? ''),
                'status' => (string)($z['status'] ?? ''),
                'paused' => !empty($z['paused']),
            ];
        }
        $totalPages = (int)($r['result_info']['total_pages'] ?? 1);
        if ($page >= $totalPages) {
            break;
        }
        $page++;
    }
    json_out(['ok' => true, 'zones' => $zones]);
}

function action_records(): void
{
    $zone = valid_id(in('zone', ''));
    $page = max(1, (int)in('page', 1));
    $perPage = min(200, max(1, (int)in('per_page', 100)));
    $query = ['page' => $page, 'per_page' => $perPage, 'order' => 'name', 'direction' => 'asc'];
    $type = strtoupper(trim((string)in('type', '')));
    if ($type !== '' && in_array($type, ALLOWED_TYPES, true)) {
        $query['type'] = $type;
    }
    $r = cf_api('GET', '/zones/' . $zone . '/dns_records', null, $query);
    $records = [];
    foreach (($r['result'] ?? []) as $rec) {
        if (is_array($rec)) {
            $records[] = map_record($rec);
        }
    }
    $info = $r['result_info'] ?? ['page' => $page, 'total_pages' => 1, 'total_count' => count($records)];
    json_out([
        'ok' => true,
        'records' => $records,
        'info' => $info,
        'zone' => zone_name($zone),
    ]);
}

function action_save_record(): void
{
    $zone = valid_id(in('zone', ''));
    $zoneName = zone_name($zone);
    $payload = build_payload($INPUT, $zoneName);
    $idRaw = trim((string)in('id', ''));
    if ($idRaw !== '') {
        $id = valid_id($idRaw);
        $r = cf_api('PUT', '/zones/' . $zone . '/dns_records/' . $id, $payload);
    } else {
        $r = cf_api('POST', '/zones/' . $zone . '/dns_records', $payload);
    }
    json_out(['ok' => true, 'record' => map_record(is_array($r['result'] ?? null) ? $r['result'] : [])]);
}

function action_delete_record(): void
{
    $zone = valid_id(in('zone', ''));
    $id = valid_id(in('id', ''));
    cf_api('DELETE', '/zones/' . $zone . '/dns_records/' . $id);
    json_out(['ok' => true]);
}

function account_public(array $a, string $activeId): array
{
    $token = (string)$a['token'];
    $mask = strlen($token) > 4 ? '••••••••' . substr($token, -4) : '••••';
    return [
        'id' => $a['id'],
        'name' => $a['name'],
        'token_masked' => $mask,
        'token_updated' => $a['token_updated'],
        'is_active' => $a['id'] === $activeId,
    ];
}

function action_accounts(): void
{
    $cfg = cfg_load();
    $list = accounts_get($cfg);
    $active = active_account_id($cfg);
    $out = [];
    foreach ($list as $a) {
        $out[] = account_public($a, $active);
    }
    json_out(['ok' => true, 'accounts' => $out, 'active' => $active]);
}

function action_account_add(): void
{
    $name = trim((string)in('name', ''));
    $token = trim((string)in('token', ''));
    if ($token === '') {
        fail(t('请填写 API Token', 'Please enter an API Token'), 400);
    }
    if ($name === '') {
        $name = t('未命名账号', 'Unnamed account');
    }
    cf_api('GET', '/zones', null, ['per_page' => 1], $token);
    $cfg = cfg_load();
    $list = accounts_get($cfg);
    foreach ($list as $a) {
        if ($a['token'] === $token) {
            fail(t('该 Token 已存在于账号「', 'This token already exists in account "') . $a['name'] . t('」', '"'), 400);
        }
    }
    $wasEmpty = count($list) === 0;
    $id = bin2hex(random_bytes(16));
    $now = date('c');
    $cfg['accounts'][] = [
        'id' => $id,
        'name' => $name,
        'token' => $token,
        'created_at' => $now,
        'token_updated' => $now,
    ];
    if ($wasEmpty || empty($cfg['active_account'])) {
        $cfg['active_account'] = $id;
    }
    cfg_save($cfg);
    json_out(['ok' => true, 'id' => $id]);
}

function action_account_update(): void
{
    $id = trim((string)in('id', ''));
    if ($id === '') {
        fail(t('缺少账号 ID', 'Missing account ID'), 400);
    }
    $name = trim((string)in('name', ''));
    if ($name === '') {
        fail(t('请填写账号名称', 'Please enter an account name'), 400);
    }
    $token = trim((string)in('token', ''));
    $cfg = cfg_load();
    $list = accounts_get($cfg);
    if ($token !== '') {
        cf_api('GET', '/zones', null, ['per_page' => 1], $token);
        foreach ($list as $a) {
            if ($a['id'] !== $id && $a['token'] === $token) {
                fail(t('该 Token 已存在于账号「', 'This token already exists in account "') . $a['name'] . t('」', '"'), 400);
            }
        }
    }
    $found = false;
    $rawAccounts = isset($cfg['accounts']) && is_array($cfg['accounts']) ? $cfg['accounts'] : [];
    foreach ($rawAccounts as &$a) {
        if (is_array($a) && (string)($a['id'] ?? '') === $id) {
            $a['name'] = $name;
            if ($token !== '') {
                $a['token'] = $token;
                $a['token_updated'] = date('c');
            }
            $found = true;
            break;
        }
    }
    unset($a);
    if (!$found) {
        fail(t('账号不存在', 'Account not found'), 404);
    }
    $cfg['accounts'] = $rawAccounts;
    cfg_save($cfg);
    json_out(['ok' => true]);
}

function action_account_delete(): void
{
    $id = trim((string)in('id', ''));
    if ($id === '') {
        fail(t('缺少账号 ID', 'Missing account ID'), 400);
    }
    $cfg = cfg_load();
    $rawAccounts = isset($cfg['accounts']) && is_array($cfg['accounts']) ? $cfg['accounts'] : [];
    $new = [];
    $removed = false;
    foreach ($rawAccounts as $a) {
        if (is_array($a) && (string)($a['id'] ?? '') === $id) {
            $removed = true;
            continue;
        }
        $new[] = $a;
    }
    if (!$removed) {
        fail(t('账号不存在', 'Account not found'), 404);
    }
    $cfg['accounts'] = $new;
    $list = accounts_get($cfg);
    $active = (string)($cfg['active_account'] ?? '');
    if ($active === $id) {
        $active = $list[0]['id'] ?? '';
    }
    $cfg['active_account'] = $active;
    cfg_save($cfg);
    unset($_SESSION['zone_names']);
    json_out(['ok' => true]);
}

function action_account_set_active(): void
{
    $id = trim((string)in('id', ''));
    if ($id === '') {
        fail(t('缺少账号 ID', 'Missing account ID'), 400);
    }
    $cfg = cfg_load();
    $list = accounts_get($cfg);
    $ok = false;
    foreach ($list as $a) {
        if ($a['id'] === $id) {
            $ok = true;
            break;
        }
    }
    if (!$ok) {
        fail(t('账号不存在', 'Account not found'), 404);
    }
    $cfg['active_account'] = $id;
    cfg_save($cfg);
    unset($_SESSION['zone_names']);
    json_out(['ok' => true]);
}

function dispatch_action(): void
{
    global $ACTION;
    switch ($ACTION) {
        case 'setup':
            action_setup();
            break;
        case 'login':
            action_login();
            break;
        case 'logout':
            action_logout();
            break;
        case 'change_password':
            require_login();
            check_csrf();
            action_change_password();
            break;
        case 'zones':
            require_login();
            check_csrf();
            action_zones();
            break;
        case 'records':
            require_login();
            check_csrf();
            action_records();
            break;
        case 'save_record':
            require_login();
            check_csrf();
            action_save_record();
            break;
        case 'delete_record':
            require_login();
            check_csrf();
            action_delete_record();
            break;
        case 'accounts':
            require_login();
            check_csrf();
            action_accounts();
            break;
        case 'account_add':
            require_login();
            check_csrf();
            action_account_add();
            break;
        case 'account_update':
            require_login();
            check_csrf();
            action_account_update();
            break;
        case 'account_delete':
            require_login();
            check_csrf();
            action_account_delete();
            break;
        case 'account_set_active':
            require_login();
            check_csrf();
            action_account_set_active();
            break;
        default:
            fail(t('未知操作', 'Unknown action'), 400);
    }
}

if ($ACTION !== '') {
    try {
        dispatch_action();
    } catch (RuntimeException $e) {
        $code = $e->getCode();
        if ($code < 400 || $code > 599) {
            $code = 400;
        }
        json_out(['ok' => false, 'error' => $e->getMessage()], $code);
    } catch (Throwable $e) {
        json_out(['ok' => false, 'error' => '服务器内部错误'], 500);
    }
}

/* ---------- 页面 ---------- */

$cfg = cfg_load();
$hasAdmin = !empty($cfg['password_hash']);
$authed = $hasAdmin && !empty($_SESSION['auth']);
$tokenSet = count(accounts_get($cfg)) > 0;
$view = !$hasAdmin ? 'setup' : ($authed ? 'dash' : 'login');

header('Content-Type: text/html; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; form-action 'self'");
header('Cache-Control: no-store');

$initial = [
    'view' => $view,
    'csrf' => $_SESSION['csrf'],
    'tokenSet' => $tokenSet,
];
?>
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0b1120">
<title>Cloudflare DNS 管理</title>
<style>
:root{
  --bg:#070d1a; --card:#111b30; --card2:#15213a;
  --border:rgba(148,163,184,.14); --border2:rgba(148,163,184,.24);
  --text:#eef4ff; --muted:#8b9bb4;
  --accent:#f6821f; --accent2:#ffb15c;
  --green:#22c55e; --danger:#ef4444;
  --radius:16px;
}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;padding:0}
body{
  min-height:100vh;color:var(--text);
  background:
    radial-gradient(700px 420px at 85% -10%,rgba(246,130,31,.15),transparent 60%),
    radial-gradient(700px 420px at 0% 10%,rgba(59,130,246,.12),transparent 55%),
    var(--bg);
  background-attachment:fixed;
  font-family:system-ui,-apple-system,"Segoe UI",Roboto,"PingFang SC","Microsoft YaHei",sans-serif;
  font-size:15px;line-height:1.55;
  -webkit-font-smoothing:antialiased;
}
[hidden]{display:none!important}
button,input,select,textarea{font:inherit}
a{color:var(--accent2);text-decoration:none}

/* 按钮与表单 */
.btn{
  display:inline-flex;align-items:center;justify-content:center;gap:6px;
  min-height:44px;padding:10px 16px;border-radius:11px;
  border:1px solid var(--border2);background:rgba(255,255,255,.04);
  color:var(--text);cursor:pointer;white-space:nowrap;
  transition:transform .12s ease,background .15s ease,border-color .15s ease;
}
.btn:hover{background:rgba(255,255,255,.09)}
.btn:active{transform:scale(.97)}
.btn:disabled{opacity:.5;cursor:not-allowed}
.btn-primary{
  background:linear-gradient(135deg,var(--accent),var(--accent2));
  border-color:transparent;color:#1a1205;font-weight:700;
  box-shadow:0 8px 20px rgba(246,130,31,.22);
}
.btn-primary:hover{background:linear-gradient(135deg,var(--accent),var(--accent2));filter:brightness(1.07)}
.btn-danger{background:rgba(239,68,68,.12);border-color:rgba(239,68,68,.35);color:#fca5a5}
.btn-danger:hover{background:rgba(239,68,68,.22)}
.btn-sm{min-height:38px;padding:7px 13px;font-size:13px;border-radius:10px}
.btn-icon{width:44px;padding:0;min-height:44px;font-size:18px}
.muted{color:var(--muted)}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;word-break:break-all}
label{display:block;font-size:12.5px;color:#b9c7da;margin-bottom:6px;font-weight:600}
input[type=text],input[type=password],input[type=number],select,textarea{
  width:100%;min-height:46px;padding:10px 13px;border-radius:11px;
  border:1px solid #2c3a52;background:#0b1425;color:var(--text);outline:none;
  transition:border-color .15s ease,box-shadow .15s ease;
}
input:focus,select:focus,textarea:focus{border-color:var(--accent);box-shadow:0 0 0 3px rgba(246,130,31,.16)}
textarea{resize:vertical;min-height:84px;line-height:1.5}
select{appearance:none;-webkit-appearance:none;
  background-image:linear-gradient(45deg,transparent 50%,#8b9bb4 50%),linear-gradient(135deg,#8b9bb4 50%,transparent 50%);
  background-position:calc(100% - 17px) 50%,calc(100% - 12px) 50%;
  background-size:5px 5px,5px 5px;background-repeat:no-repeat;padding-right:34px;
}
.field{margin-bottom:14px}
.hint{font-size:12px;color:var(--muted);margin-top:6px;line-height:1.5}
.form-error{background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.35);color:#fca5a5;padding:9px 11px;border-radius:10px;font-size:13px;margin-bottom:12px}
.banner{background:rgba(246,130,31,.12);border:1px solid rgba(246,130,31,.35);color:#fed7aa;padding:11px 14px;border-radius:12px;margin-bottom:12px;font-size:13px}

/* 品牌与登录页 */
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.brand-logo{
  width:38px;height:38px;border-radius:11px;flex:none;
  background:linear-gradient(135deg,var(--accent),var(--accent2));
  display:flex;align-items:center;justify-content:center;color:#1a1205;font-weight:900;
  box-shadow:0 6px 16px rgba(246,130,31,.25);
}
.brand h1{font-size:17px;margin:0;font-weight:750;letter-spacing:.01em;white-space:nowrap;min-width:0;overflow:hidden;text-overflow:ellipsis}
.auth-wrap{min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px 18px}
.auth-card{
  width:100%;max-width:400px;background:linear-gradient(180deg,rgba(255,255,255,.03),transparent) var(--card);
  border:1px solid var(--border);border-radius:20px;padding:28px 22px 24px;
  box-shadow:0 24px 60px rgba(0,0,0,.35);
}
.auth-card .brand{justify-content:center;margin-bottom:18px}
.auth-card .brand h1{font-size:20px}
.auth-card .sub{color:var(--muted);font-size:13px;margin:0 0 22px;text-align:center}
.auth-card .btn{width:100%;min-height:48px;font-size:15px}
.auth-foot{margin-top:18px;text-align:center;font-size:12px;color:var(--muted)}

/* 主界面布局 */
.wrap{max-width:960px;margin:0 auto;padding:0 14px calc(36px + env(safe-area-inset-bottom))}
.topbar{
  position:sticky;top:0;z-index:30;
  display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;row-gap:8px;
  margin:0 -14px 12px;padding:12px 14px 10px;
  background:linear-gradient(180deg,rgba(7,13,26,.97) 72%,rgba(7,13,26,0));
  backdrop-filter:blur(12px);
}
.topbar .brand{flex:1 1 auto;min-width:0;overflow:hidden}
.top-actions{display:flex;gap:8px;flex:none;margin-left:auto}
.top-actions .btn{min-height:38px;padding:7px 12px;font-size:13px}
.card{
  background:linear-gradient(180deg,rgba(255,255,255,.025),transparent) var(--card);
  border:1px solid var(--border);border-radius:var(--radius);
}
.zone-card{padding:12px;margin-bottom:12px;display:flex;flex-direction:column;gap:10px}
.zone-row{display:flex;gap:8px;align-items:center}
.zone-row select{flex:1;min-width:0}
.zone-tools{display:flex;gap:8px;align-items:center}
.zone-tools select{width:auto;flex:none;min-width:104px}
.zone-tools .btn-add{flex:1;min-height:46px;font-size:15px}
.list-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 2px 10px;font-size:13px;color:var(--muted)}

/* 记录卡片 */
.record-list{display:grid;grid-template-columns:1fr;gap:10px}
.rec-card{
  background:linear-gradient(180deg,rgba(255,255,255,.025),transparent) var(--card);
  border:1px solid var(--border);border-radius:15px;padding:13px 14px;
  display:flex;flex-direction:column;gap:9px;min-width:0;
  transition:border-color .15s ease;
}
.rec-card:hover{border-color:var(--border2)}
.rec-top{display:flex;align-items:center;gap:8px;min-width:0}
.type-badge{
  display:inline-flex;align-items:center;justify-content:center;flex:none;
  min-width:46px;padding:3px 8px;border-radius:8px;font-size:11px;font-weight:800;
  background:rgba(246,130,31,.14);color:#ffb15c;border:1px solid rgba(246,130,31,.3);
  letter-spacing:.02em;
}
.rec-name{font-weight:650;font-size:13.5px;flex:1;min-width:0;overflow-wrap:anywhere;line-height:1.45}
.rec-content{
  color:#c7d3e4;font-size:12.5px;overflow-wrap:anywhere;line-height:1.5;
  background:rgba(2,6,16,.42);border:1px solid rgba(148,163,184,.08);
  border-radius:10px;padding:8px 10px;
}
.rec-meta{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.meta-chip{
  display:inline-flex;align-items:center;min-height:30px;padding:3px 10px;border-radius:999px;
  font-size:12px;color:var(--muted);background:rgba(255,255,255,.03);
  border:1px solid var(--border);
}
.pill{
  display:inline-flex;align-items:center;gap:6px;min-height:30px;padding:3px 11px;
  border-radius:999px;font-size:12px;font-weight:650;cursor:pointer;
  border:1px solid var(--border2);background:rgba(255,255,255,.03);color:#c7d3e4;
  transition:background .15s ease;
}
.pill::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.pill.on{background:rgba(246,130,31,.16);border-color:rgba(246,130,31,.5);color:#ffb15c}
.pill.off:hover{background:rgba(255,255,255,.07)}
.pill:disabled{opacity:.6;cursor:wait}
.rec-actions{display:flex;gap:8px;margin-top:1px}
.rec-actions .btn{flex:1;min-height:40px;font-size:13px}

.empty{padding:44px 18px;text-align:center;color:var(--muted);font-size:14px}
.pager{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 2px 2px;flex-wrap:wrap;font-size:13px;color:var(--muted)}
.pager .btns{display:flex;gap:8px;margin-left:auto}
.pager .btn{min-width:86px}
.spinner{width:18px;height:18px;border-radius:50%;border:2px solid rgba(255,255,255,.18);border-top-color:var(--accent);display:inline-block;animation:spin .8s linear infinite;vertical-align:middle}
@keyframes spin{to{transform:rotate(360deg)}}

/* 弹窗 */
.modal{
  position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;
  padding:18px;background:rgba(2,6,16,.72);backdrop-filter:blur(6px);
}
.modal-card{
  width:100%;max-width:540px;max-height:88vh;overflow-y:auto;
  background:#101a2e;border:1px solid var(--border2);border-radius:18px;
  padding:20px;box-shadow:0 30px 80px rgba(0,0,0,.5);
}
.modal-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:16px}
.modal-head h2{margin:0;font-size:16px;font-weight:750}
.icon-x{background:transparent;border:0;color:var(--muted);font-size:24px;line-height:1;cursor:pointer;padding:4px 8px;border-radius:8px}
.icon-x:hover{color:#fff;background:rgba(255,255,255,.06)}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.inline-check{display:flex;align-items:center;gap:10px;cursor:pointer;user-select:none;font-weight:500;color:var(--text);font-size:14px}
.inline-check input{width:18px;height:18px;accent-color:var(--accent);margin:0;flex:none}
.section-title{font-size:12px;font-weight:750;color:#cbd5e1;text-transform:uppercase;letter-spacing:.05em;margin:18px 0 10px;padding-top:14px;border-top:1px solid var(--border)}
.section-title:first-child{border-top:0;padding-top:0;margin-top:0}
.token-state{font-size:12px;margin-left:6px;text-transform:none;letter-spacing:0}
.modal-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}
.modal-actions .btn{min-width:96px}

/* 提示 */
.toast{
  position:fixed;left:50%;bottom:calc(20px + env(safe-area-inset-bottom));transform:translateX(-50%);
  z-index:99;max-width:calc(100% - 32px);padding:11px 16px;border-radius:12px;font-size:13px;
  background:#1d2b44;border:1px solid var(--border2);color:var(--text);text-align:center;
  box-shadow:0 12px 30px rgba(0,0,0,.45);
}
.toast.bad{background:#3b1218;border-color:rgba(239,68,68,.45);color:#fecaca}
.toast.ok{border-color:rgba(34,197,94,.4)}

/* 手机适配 */
@media (min-width:760px){
  .record-list{grid-template-columns:repeat(auto-fill,minmax(380px,1fr))}
  .zone-card{flex-direction:row;align-items:center;flex-wrap:wrap}
  .zone-row{flex:1;min-width:240px}
  .zone-tools{flex:none}
}
@media (max-width:640px){
  body{font-size:15px}
  input[type=text],input[type=password],input[type=number],select,textarea{font-size:16px}
  .wrap{padding:0 12px calc(32px + env(safe-area-inset-bottom))}
  .topbar{margin:0 -12px 10px;padding:10px 12px 8px;row-gap:8px}
  .brand-logo{width:32px;height:32px}
  .brand h1{font-size:15px}
  .top-actions{gap:6px}
  .top-actions .btn{min-height:36px;padding:6px 9px;font-size:12.5px}
  .zone-card{padding:10px;gap:8px}
  .zone-tools .btn-add{min-height:44px}
  .rec-card{padding:12px}
  .pager{flex-direction:column;align-items:stretch;text-align:center}
  .pager .btns{width:100%;margin-left:0}
  .pager .btn{flex:1}
  .modal{padding:0;align-items:flex-end}
  .modal-card{
    max-width:none;width:100%;max-height:92dvh;border-radius:22px 22px 0 0;
    padding:8px 16px calc(18px + env(safe-area-inset-bottom));border-bottom:0;
    animation:sheetIn .22s ease;
  }
  .modal-card::before{content:"";display:block;width:40px;height:4px;border-radius:999px;background:rgba(148,163,184,.35);margin:2px auto 12px}
  .modal-actions{flex-direction:row-reverse}
  .modal-actions .btn{flex:1}
  .row2{grid-template-columns:1fr}
  .auth-wrap{padding:20px 16px}
  .auth-card{padding:26px 20px 22px}
}
@keyframes sheetIn{from{transform:translateY(24px);opacity:0}to{transform:translateY(0);opacity:1}}

/* 多账号 */
.banner{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.account-card{padding:10px 12px;margin-bottom:10px}
.account-row{display:flex;align-items:center;gap:8px}
.account-row .lbl{font-size:13px;color:var(--muted);flex:none}
.account-row select{flex:1;min-width:0;min-height:42px}
.account-row .btn{flex:none}
.account-list{display:flex;flex-direction:column;gap:8px;margin-bottom:4px}
.account-item{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:rgba(255,255,255,.03);border:1px solid var(--border);border-radius:12px;padding:10px 12px}
.account-info{min-width:0;flex:1}
.account-name{font-weight:650;font-size:14px;display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.account-token{font-size:11.5px;margin-top:3px;color:var(--muted)}
.active-badge{font-size:10.5px;font-weight:700;color:#ffb15c;background:rgba(246,130,31,.16);border:1px solid rgba(246,130,31,.4);border-radius:999px;padding:1px 7px}
.account-item-actions{display:flex;gap:6px;flex:none;flex-wrap:wrap}
.account-item-actions .btn{min-height:34px;padding:5px 10px}
.account-empty{padding:16px;text-align:center;color:var(--muted);font-size:13px;border:1px dashed var(--border2);border-radius:12px}

.auth-card .auth-top{display:flex;justify-content:flex-end;margin:-4px -4px 2px 0}
.auth-card .lang-toggle{position:static;min-height:32px;padding:4px 10px;font-size:12px;border-radius:999px}

/* 主题切换按钮（跟随系统 / 浅色 / 深色） */
.btn.theme-toggle{
  width:38px;min-width:38px;min-height:38px;padding:0;flex:none;
  display:inline-flex;align-items:center;justify-content:center;
}
.btn.theme-toggle svg{width:18px;height:18px;display:block}
.auth-card .auth-top{display:flex;justify-content:flex-end;align-items:center;gap:6px;margin:-4px -4px 2px 0}
.auth-card .theme-toggle{width:32px;min-width:32px;min-height:32px;height:32px}
.auth-card .theme-toggle svg{width:16px;height:16px}
@media (max-width:640px){
  .top-actions .btn.theme-toggle{width:36px;min-width:36px;min-height:36px;padding:0}
}

/* 浅色主题 */
html[data-theme="light"] {
  --bg: #f3f6fb;
  --card: #ffffff;
  --card2: #f1f5fb;
  --border: rgba(15, 23, 42, .12);
  --border2: rgba(15, 23, 42, .22);
  --text: #162033;
  --muted: #64748b;
  --accent: #ea7108;
  --accent2: #f59e0b;
  --green: #16a34a;
  --danger: #dc2626;
}
html[data-theme="light"] body {
  color: var(--text);
  background:
    radial-gradient(700px 420px at 85% -10%, rgba(246, 130, 31, .12), transparent 60%),
    radial-gradient(700px 420px at 0% 10%, rgba(59, 130, 246, .10), transparent 55%),
    var(--bg);
}
html[data-theme="light"] a { color: #c2410c; }
html[data-theme="light"] .topbar {
  background: linear-gradient(180deg, rgba(243, 246, 251, .97) 72%, rgba(243, 246, 251, 0));
}
html[data-theme="light"] .card,
html[data-theme="light"] .auth-card,
html[data-theme="light"] .rec-card {
  background: #ffffff;
  box-shadow: 0 8px 24px rgba(15, 23, 42, .06);
}
html[data-theme="light"] .btn {
  background: #ffffff;
  border-color: #cbd5e1;
  color: #162033;
}
html[data-theme="light"] .btn:hover { background: #f1f5f9; }
html[data-theme="light"] .btn-primary {
  color: #1a1205;
  background: linear-gradient(135deg, #f6821f, #fb923c);
  border-color: transparent;
}
html[data-theme="light"] .btn-primary:hover { background: linear-gradient(135deg, #f6821f, #fb923c); }
html[data-theme="light"] .btn-danger {
  background: #fef2f2;
  border-color: #fecaca;
  color: #b91c1c;
}
html[data-theme="light"] .btn-danger:hover { background: #fee2e2; }
html[data-theme="light"] label { color: #475569; }
html[data-theme="light"] input[type=text],
html[data-theme="light"] input[type=password],
html[data-theme="light"] input[type=number],
html[data-theme="light"] select,
html[data-theme="light"] textarea {
  background: #f8fafc;
  border-color: #cbd5e1;
  color: #162033;
}
html[data-theme="light"] input:focus,
html[data-theme="light"] select:focus,
html[data-theme="light"] textarea:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px rgba(246, 130, 31, .16);
}
html[data-theme="light"] .rec-content {
  background: #f8fafc;
  border-color: rgba(15, 23, 42, .08);
  color: #334155;
}
html[data-theme="light"] .type-badge {
  color: #c2410c;
  background: rgba(246, 130, 31, .12);
  border-color: rgba(246, 130, 31, .28);
}
html[data-theme="light"] .pill {
  background: #ffffff;
  border-color: var(--border2);
  color: #334155;
}
html[data-theme="light"] .pill.on {
  color: #c2410c;
  background: rgba(246, 130, 31, .13);
  border-color: rgba(246, 130, 31, .45);
}
html[data-theme="light"] .meta-chip { background: #f1f5f9; color: #64748b; }
html[data-theme="light"] .active-badge {
  color: #c2410c;
  background: rgba(246, 130, 31, .12);
  border-color: rgba(246, 130, 31, .35);
}
html[data-theme="light"] .section-title { color: #475569; }
html[data-theme="light"] .banner {
  color: #9a3412;
  background: #fff7ed;
  border-color: #fed7aa;
}
html[data-theme="light"] .form-error {
  background: #fef2f2;
  border-color: #fecaca;
  color: #b91c1c;
}
html[data-theme="light"] .modal { background: rgba(15, 23, 42, .38); }
html[data-theme="light"] .modal-card {
  background: #ffffff;
  border-color: var(--border2);
  box-shadow: 0 24px 60px rgba(15, 23, 42, .22);
}
html[data-theme="light"] .icon-x:hover { color: #162033; background: #f1f5f9; }
html[data-theme="light"] .toast {
  background: #ffffff;
  border-color: #cbd5e1;
  color: #162033;
  box-shadow: 0 12px 30px rgba(15, 23, 42, .18);
}
html[data-theme="light"] .toast.bad {
  background: #fef2f2;
  border-color: #fecaca;
  color: #b91c1c;
}
html[data-theme="light"] .account-item { background: #f8fafc; }
html[data-theme="light"] .account-empty { border-color: var(--border2); }
html[data-theme="light"] .pager { color: #64748b; }
html[data-theme="light"] .list-head { color: #64748b; }


/* GitHub 仓库图标链接 */
.btn.gh-link{width:38px;min-width:38px;min-height:38px;padding:0;display:inline-flex;align-items:center;justify-content:center;flex:none}
.btn.gh-link svg{width:18px;height:18px;fill:currentColor;display:block}
.auth-gh{display:flex;justify-content:center;align-items:center;gap:5px;margin-top:4px}
.gh-inline{display:inline-flex;align-items:center;gap:4px;color:var(--accent2);text-decoration:none;font-size:12px;line-height:1.2}
.gh-inline svg{width:12px;height:12px;fill:currentColor;display:block;flex:none}
html[data-theme="light"] .gh-inline{color:#c2410c}
@media (max-width:640px){
  .top-actions .btn.gh-link{width:36px;min-width:36px;min-height:36px;padding:0}
  .top-actions .btn.gh-link svg{width:17px;height:17px}
}
</style>
<script>
(function () {
  'use strict';
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  var hostTheme = null;
  var mode = 'auto';
  var ICONS = {
    auto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/></svg>',
    light: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4 12H2M22 12h-2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M19.07 4.93l-1.41 1.41M6.34 17.66l-1.41 1.41"/></svg>',
    dark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>'
  };
  try {
    var saved = localStorage.getItem('cfdns_theme');
    if (saved === 'auto' || saved === 'light' || saved === 'dark') mode = saved;
  } catch (e) {}
  function systemTheme() {
    if (hostTheme === 'light' || hostTheme === 'dark') return hostTheme;
    return (mq && mq.matches) ? 'light' : 'dark';
  }
  function effectiveTheme() { return mode === 'auto' ? systemTheme() : mode; }
  function apply() {
    var theme = effectiveTheme();
    document.documentElement.setAttribute('data-theme', theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#f3f7fb' : '#0b1120');
    var buttons = document.querySelectorAll('.theme-toggle');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].innerHTML = ICONS[mode];
      buttons[i].setAttribute('data-mode', mode);
    }
  }
  function setMode(next) {
    mode = (next === 'light' || next === 'dark' || next === 'auto') ? next : 'auto';
    try { localStorage.setItem('cfdns_theme', mode); } catch (e) {}
    apply();
    return mode;
  }
  function cycle() {
    return setMode(mode === 'auto' ? 'light' : (mode === 'light' ? 'dark' : 'auto'));
  }
  function setHostTheme(theme) {
    if (theme === 'light' || theme === 'dark') {
      hostTheme = theme;
      apply();
    }
  }
  window.__cfdnsTheme = {
    getMode: function () { return mode; },
    getTheme: effectiveTheme,
    getSystemTheme: systemTheme,
    setMode: setMode,
    cycle: cycle,
    setHostTheme: setHostTheme,
    apply: apply
  };
  if (mq) {
    var onChange = function () { apply(); };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }
  document.addEventListener('DOMContentLoaded', apply);
  apply();
})();
</script>
</head>
<body>
<div id="toast" class="toast" hidden></div>

<section id="view-setup" class="auth-wrap" hidden>
  <div class="auth-card">
    <div class="auth-top"><button type="button" class="btn btn-sm theme-toggle" aria-label="主题切换" title="主题切换"></button></div>
    <div class="brand">
      <div class="brand-logo"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19a4.5 4.5 0 0 0 .9-8.9A6.5 6.5 0 0 0 6 9.5 4.75 4.75 0 0 0 6.5 19h11z"/></svg></div>
      <h1>Cloudflare DNS</h1>
    </div>
    <p class="sub" data-i18n="setupSub">首次使用，请设置管理密码</p>
    <form id="setup-form">
      <div class="field"><label data-i18n="setupPwdLabel">管理密码（至少 6 位）</label><input type="password" id="setup-password" required autocomplete="new-password" placeholder="设置管理密码" data-i18n-ph="setupPwdPh"></div>
      <div class="field"><label data-i18n="confirmPwdLabel">确认密码</label><input type="password" id="setup-password2" required autocomplete="new-password" placeholder="再输入一次" data-i18n-ph="confirmPwdPh"></div>
      <div class="field"><label data-i18n="setupTokenLabel">Cloudflare API Token（可稍后设置）</label><input type="password" id="setup-token" autocomplete="off" placeholder="可选" data-i18n-ph="setupTokenPh"></div>
      <div id="setup-error" class="form-error" hidden></div>
      <button type="submit" class="btn btn-primary" id="setup-btn" data-i18n="setupBtn">开始使用</button>
    </form>
    <p class="auth-foot" data-i18n="setupFoot">Token 权限建议：Zone 读取 + DNS 编辑</p>
    <p class="auth-foot auth-gh"><a class="gh-inline gh-link" href="https://github.com/mydaoke/cfdns-admin" target="_blank" rel="noopener noreferrer" aria-label="我的 GitHub 仓库"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.535-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.245 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>GitHub 仓库</a></p>
  </div>
</section>

<section id="view-login" class="auth-wrap" hidden>
  <div class="auth-card">
    <div class="auth-top"><button type="button" class="btn btn-sm theme-toggle" aria-label="主题切换" title="主题切换"></button></div>
    <div class="brand">
      <div class="brand-logo"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19a4.5 4.5 0 0 0 .9-8.9A6.5 6.5 0 0 0 6 9.5 4.75 4.75 0 0 0 6.5 19h11z"/></svg></div>
      <h1>Cloudflare DNS</h1>
    </div>
    <p class="sub" data-i18n="loginSub">登录管理后台</p>
    <form id="login-form">
      <div class="field"><label data-i18n="loginPwdLabel">管理密码</label><input type="password" id="login-password" required autocomplete="current-password" placeholder="输入管理密码" data-i18n-ph="loginPwdPh"></div>
      <div id="login-error" class="form-error" hidden></div>
      <button type="submit" class="btn btn-primary" id="login-btn" data-i18n="loginBtn">登录</button>
    </form>
    <p class="auth-foot" data-i18n="loginFoot">Cloudflare DNS 管理</p>
    <p class="auth-foot auth-gh"><a class="gh-inline gh-link" href="https://github.com/mydaoke/cfdns-admin" target="_blank" rel="noopener noreferrer" aria-label="我的 GitHub 仓库"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.535-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.245 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>GitHub 仓库</a></p>
  </div>
</section>

<div id="view-dash" class="wrap" hidden>
  <div class="topbar">
    <div class="brand">
      <div class="brand-logo"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19a4.5 4.5 0 0 0 .9-8.9A6.5 6.5 0 0 0 6 9.5 4.75 4.75 0 0 0 6.5 19h11z"/></svg></div>
      <h1>Cloudflare DNS</h1>
    </div>
    <div class="top-actions">
      <button type="button" class="btn theme-toggle" id="theme-toggle-top" aria-label="主题切换" title="主题切换"></button>
      <a class="btn gh-link" id="gh-link-top" href="https://github.com/mydaoke/cfdns-admin" target="_blank" rel="noopener noreferrer" title="我的 GitHub 仓库" aria-label="我的 GitHub 仓库"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.535-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.245 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg></a>
      <button class="btn" id="btn-settings" data-i18n="settingsBtn">设置</button>
      <button class="btn" id="btn-logout" data-i18n="logoutBtn">退出</button>
    </div>
  </div>
  <div id="token-banner" class="banner" hidden>
    <span data-i18n="bannerText">还没有配置 Cloudflare API Token。</span>
    <button type="button" class="btn btn-sm" id="btn-banner-account" data-i18n="bannerAdd">添加账号</button>
  </div>
  <div class="card account-card">
    <div class="account-row">
      <span class="lbl" data-i18n="accountLabel">账号</span>
      <select id="account-select" aria-label="选择 Cloudflare 账号"></select>
      <button class="btn btn-sm" id="btn-manage-accounts" data-i18n="manageBtn">管理</button>
    </div>
  </div>
  <div class="card zone-card">
    <div class="zone-row">
      <select id="zone-select" aria-label="选择域名"><option value="" data-i18n="loading">加载中…</option></select>
      <button class="btn btn-icon" id="btn-refresh-zones" title="刷新域名列表" data-i18n-title="zoneRefreshTitle" aria-label="刷新域名">↻</button>
    </div>
    <div class="zone-tools">
      <select id="type-filter" aria-label="按类型筛选">
        <option value="" data-i18n="typeAll">全部类型</option>
        <option value="A">A</option><option value="AAAA">AAAA</option>
        <option value="CNAME">CNAME</option><option value="TXT">TXT</option>
        <option value="MX">MX</option><option value="NS">NS</option>
        <option value="PTR">PTR</option><option value="SRV">SRV</option>
        <option value="CAA">CAA</option>
      </select>
      <button class="btn btn-primary btn-add" id="btn-add-record" data-i18n="addRecordBtn">＋ 新增记录</button>
    </div>
  </div>
  <div class="list-head">
    <span id="list-summary" data-i18n="listSummary">DNS 记录</span>
    <button class="btn btn-sm" id="btn-refresh-records" data-i18n="refreshRecordsBtn">↻ 刷新</button>
  </div>
  <div id="records-body" class="record-list"></div>
  <div id="records-empty" class="empty card" hidden data-i18n="emptySelectZone">请选择域名</div>
  <div id="records-loading" class="empty card" hidden><span class="spinner"></span> <span data-i18n="loading">加载中…</span></div>
  <div class="pager" id="pager" hidden>
    <span id="pager-info"></span>
    <div class="btns">
      <button class="btn" id="btn-prev" data-i18n="prevPage">上一页</button>
      <button class="btn" id="btn-next" data-i18n="nextPage">下一页</button>
    </div>
  </div>
</div>

<div class="modal" id="record-modal" hidden>
  <div class="modal-card">
    <div class="modal-head"><h2 id="record-modal-title">新增记录</h2><button type="button" class="icon-x" data-close="record-modal" aria-label="关闭">×</button></div>
    <form id="record-form">
      <div class="row2">
        <div class="field">
          <label data-i18n="typeLabel">类型</label>
          <select id="rec-type">
            <option value="A">A</option><option value="AAAA">AAAA</option>
            <option value="CNAME">CNAME</option><option value="TXT">TXT</option>
            <option value="MX">MX</option><option value="NS">NS</option>
            <option value="PTR">PTR</option><option value="SRV">SRV</option>
            <option value="CAA">CAA</option>
          </select>
        </div>
        <div class="field"><label data-i18n="ttlLabel">TTL（1=自动）</label><input type="number" id="rec-ttl" min="1" value="1" inputmode="numeric"></div>
      </div>
      <div class="field">
        <label data-i18n="nameLabel">名称</label>
        <input type="text" id="rec-name" placeholder="@ 或 www 或完整域名" data-i18n-ph="namePh" required autocapitalize="off" spellcheck="false">
        <div class="hint" id="rec-name-hint" data-i18n="nameHint">支持 @、子域名或完整域名</div>
      </div>
      <div class="field">
        <label id="rec-content-label" data-i18n="contentLabel">内容</label>
        <textarea id="rec-content" required autocapitalize="off" spellcheck="false"></textarea>
        <div class="hint" id="rec-content-hint"></div>
      </div>
      <div class="field" id="priority-wrap" hidden>
        <label data-i18n="mxPriorityLabel">MX 优先级</label>
        <input type="number" id="rec-priority" min="0" max="65535" inputmode="numeric">
      </div>
      <div class="field" id="proxy-wrap">
        <label class="inline-check"><input type="checkbox" id="rec-proxied"> <span data-i18n="proxyCheckbox">开启 Cloudflare 代理（橙云）</span></label>
      </div>
      <div id="record-error" class="form-error" hidden></div>
      <div class="modal-actions">
        <button type="button" class="btn" data-close="record-modal" data-i18n="cancelBtn">取消</button>
        <button type="submit" class="btn btn-primary" id="rec-submit" data-i18n="saveBtn">保存</button>
      </div>
    </form>
  </div>
</div>

<div class="modal" id="settings-modal" hidden>
  <div class="modal-card">
    <div class="modal-head"><h2 data-i18n="settingsTitle">设置</h2><button type="button" class="icon-x" data-close="settings-modal" aria-label="关闭">×</button></div>
    <div class="section-title" data-i18n="accountsSectionTitle">Cloudflare 账号</div>
    <p class="hint" style="margin:-2px 0 12px" data-i18n="accountsSectionHint">支持保存多个账号 Token 并随时切换，Token 仅保存在服务器。</p>
    <button type="button" class="btn" id="btn-settings-accounts" data-i18n="manageAccountsBtn">管理账号</button>
    <div class="section-title" data-i18n="changePwdTitle">修改管理密码</div>
    <form id="password-form">
      <div class="field"><label data-i18n="currentPwdLabel">当前密码</label><input type="password" id="pwd-current" required autocomplete="current-password"></div>
      <div class="row2">
        <div class="field"><label data-i18n="newPwdLabel">新密码</label><input type="password" id="pwd-new" required autocomplete="new-password"></div>
        <div class="field"><label data-i18n="confirmNewPwdLabel">确认新密码</label><input type="password" id="pwd-new2" required autocomplete="new-password"></div>
      </div>
      <div id="password-error" class="form-error" hidden></div>
      <div class="modal-actions">
        <button type="submit" class="btn btn-primary" id="password-save" data-i18n="changePwdBtn">修改密码</button>
      </div>
    </form>
  </div>
</div>

<div class="modal" id="accounts-modal" hidden>
  <div class="modal-card">
    <div class="modal-head"><h2 data-i18n="accountsTitle">Cloudflare 账号</h2><button type="button" class="icon-x" data-close="accounts-modal" aria-label="关闭">×</button></div>
    <div id="accounts-error" class="form-error" hidden></div>
    <div id="accounts-list" class="account-list"></div>
    <div class="section-title" id="account-form-title">添加账号</div>
    <form id="account-form">
      <input type="hidden" id="account-id" value="">
      <div class="field"><label data-i18n="accountNameLabel">账号名称</label><input type="text" id="account-name" placeholder="例如：主账号" data-i18n-ph="accountNamePh" required maxlength="40" autocomplete="off"></div>
      <div class="field">
        <label data-i18n="tokenLabel">API Token</label>
        <input type="password" id="account-token" placeholder="粘贴 Cloudflare API Token" data-i18n-ph="tokenInputPh" autocomplete="off">
        <div class="hint" data-i18n="tokenHint">权限建议：Zone → Zone → Read；Zone → DNS → Edit（所有区域）。编辑账号时留空则保持原 Token。</div>
      </div>
      <div id="account-form-error" class="form-error" hidden></div>
      <div class="modal-actions">
        <button type="button" class="btn" id="account-cancel" hidden data-i18n="cancelEdit">取消编辑</button>
        <button type="submit" class="btn btn-primary" id="account-save" data-i18n="addAccount">添加账号</button>
      </div>
    </form>
  </div>
</div>

<script>
window.CFDNS = <?= json_encode($initial, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?>;
</script>
<script>
(function () {
  'use strict';
  const CF = window.CFDNS || { view: 'login', csrf: '', tokenSet: false };
  const $ = function (id) { return document.getElementById(id); };

  const I18N = {
    zh: {
      docTitle: 'Cloudflare DNS 管理',
      setupSub: '首次使用，请设置管理密码',
      setupPwdLabel: '管理密码（至少 6 位）',
      setupPwdPh: '设置管理密码',
      confirmPwdLabel: '确认密码',
      confirmPwdPh: '再输入一次',
      setupTokenLabel: 'Cloudflare API Token（可稍后设置）',
      setupTokenPh: '可选',
      setupBtn: '开始使用',
      setupFoot: 'Token 权限建议：Zone 读取 + DNS 编辑',
      loginSub: '登录管理后台',
      loginPwdLabel: '管理密码',
      loginPwdPh: '输入管理密码',
      loginBtn: '登录',
      loginFoot: 'Cloudflare DNS 管理后台',
      pwdTooShort: '管理密码至少 6 位',
      pwdMismatch: '两次输入的密码不一致',
      enterPwd: '请输入密码',
      settingsBtn: '设置',
      logoutBtn: '退出',
      bannerText: '还没有配置 Cloudflare API Token。',
      bannerAdd: '添加账号',
      accountLabel: '账号',
      manageBtn: '管理',
      noAccountsOption: '未配置账号',
      loading: '加载中…',
      zoneRefreshTitle: '刷新域名列表',
      typeAll: '全部类型',
      addRecordBtn: '＋ 新增记录',
      listSummary: 'DNS 记录',
      refreshRecordsBtn: '↻ 刷新',
      prevPage: '上一页',
      nextPage: '下一页',
      zoneNoZones: '没有可管理的域名',
      zoneLoadFail: '加载失败',
      noRecords: '这个域名下还没有记录',
      emptySelectZone: '请选择域名',
      noAccountRecords: '请先添加 Cloudflare 账号',
      listSummaryCount: 'DNS 记录 · 共 {n} 条',
      pagerInfo: '第 {page} / {pages} 页 · 共 {total} 条',
      proxyOn: '已代理',
      proxyOff: '仅 DNS',
      noProxy: '无代理',
      ttlAuto: '自动',
      editBtn: '编辑',
      deleteBtn: '删除',
      addRecordTitle: '新增记录',
      editRecordTitle: '编辑记录',
      typeLabel: '类型',
      ttlLabel: 'TTL（1=自动）',
      nameLabel: '名称',
      namePh: '@ 或 www 或完整域名',
      nameHint: '支持 @、子域名或完整域名',
      nameHintSrv: 'SRV 名称需形如 _service._proto.主机，例如 _http._tcp.example.com',
      contentLabel: '内容',
      mxPriorityLabel: 'MX 优先级',
      proxyCheckbox: '开启 Cloudflare 代理（橙云）',
      cancelBtn: '取消',
      saveBtn: '保存',
      confirmDeleteRecord: '确定删除 {type} 记录 {name} 吗？',
      deleted: '已删除',
      proxySwitchedOff: '已切换为仅 DNS',
      proxySwitchedOn: '已开启代理',
      recordUpdated: '记录已更新',
      recordAdded: '记录已添加',
      selectZoneFirst: '请先选择域名',
      settingsTitle: '设置',
      accountsSectionTitle: 'Cloudflare 账号',
      accountsSectionHint: '支持保存多个账号 Token 并随时切换，Token 仅保存在服务器。',
      manageAccountsBtn: '管理账号',
      changePwdTitle: '修改管理密码',
      currentPwdLabel: '当前密码',
      newPwdLabel: '新密码',
      confirmNewPwdLabel: '确认新密码',
      changePwdBtn: '修改密码',
      newPwdTooShort: '新密码至少 6 位',
      newPwdMismatch: '两次输入的新密码不一致',
      pwdChanged: '密码已修改',
      accountsTitle: 'Cloudflare 账号',
      accountsEmpty: '还没有账号，请在下方添加',
      activeBadge: '当前',
      activateBtn: '切换',
      addAccount: '添加账号',
      editAccount: '编辑账号',
      accountNameLabel: '账号名称',
      accountNamePh: '例如：主账号',
      tokenLabel: 'API Token',
      tokenInputPh: '粘贴 Cloudflare API Token',
      tokenInputPhEdit: '留空则保持原 Token',
      tokenHint: '权限建议：Zone → Zone → Read；Zone → DNS → Edit（所有区域）。编辑账号时留空则保持原 Token。',
      cancelEdit: '取消编辑',
      saveAccount: '保存修改',
      accountAdded: '账号已添加',
      accountUpdated: '账号已更新',
      accountDeleted: '账号已删除',
      confirmDeleteAccount: '确定删除账号「{name}」吗？',
      switchedTo: '已切换到「{name}」',
      switchedAccount: '已切换账号',
      fillAccountName: '请填写账号名称',
      fillToken: '请填写 API Token',
      langTitle: '切换语言',
      themeAuto: '跟随系统',
      themeLight: '浅色',
      themeDark: '深色',
      themeLabel: '主题：{mode}（点击切换）',
      themeToast: '主题：{mode}',
      mxPriorityRequired: 'MX 记录需要填写优先级',
      proxyToggleTitle: '点击切换代理状态',
      apiBadResponse: '服务器返回格式异常（HTTP {status}）',
      apiRequestFailed: '请求失败（HTTP {status}）',
      noZonesPermission: '账号下没有可用域名，请检查 Token 权限'
    },
    en: {
      docTitle: 'Cloudflare DNS Manager',
      setupSub: 'First-time setup — create an admin password',
      setupPwdLabel: 'Admin password (min 6 characters)',
      setupPwdPh: 'Set an admin password',
      confirmPwdLabel: 'Confirm password',
      confirmPwdPh: 'Enter it again',
      setupTokenLabel: 'Cloudflare API Token (optional, can be set later)',
      setupTokenPh: 'Optional',
      setupBtn: 'Get started',
      setupFoot: 'Suggested token permissions: Zone Read + DNS Edit',
      loginSub: 'Sign in to the admin panel',
      loginPwdLabel: 'Admin password',
      loginPwdPh: 'Enter admin password',
      loginBtn: 'Sign in',
      loginFoot: 'Cloudflare DNS Manager',
      pwdTooShort: 'Admin password must be at least 6 characters',
      pwdMismatch: 'Passwords do not match',
      enterPwd: 'Please enter your password',
      settingsBtn: 'Settings',
      logoutBtn: 'Log out',
      bannerText: 'No Cloudflare API Token configured yet.',
      bannerAdd: 'Add account',
      accountLabel: 'Account',
      manageBtn: 'Manage',
      noAccountsOption: 'No account',
      loading: 'Loading…',
      zoneRefreshTitle: 'Refresh zone list',
      typeAll: 'All types',
      addRecordBtn: '＋ New record',
      listSummary: 'DNS records',
      refreshRecordsBtn: '↻ Refresh',
      prevPage: 'Previous',
      nextPage: 'Next',
      zoneNoZones: 'No zones available',
      zoneLoadFail: 'Failed to load',
      noRecords: 'No records in this zone yet',
      emptySelectZone: 'Select a zone',
      noAccountRecords: 'Add a Cloudflare account first',
      listSummaryCount: 'DNS records · {n} total',
      pagerInfo: 'Page {page} / {pages} · {total} total',
      proxyOn: 'Proxied',
      proxyOff: 'DNS only',
      noProxy: 'No proxy',
      ttlAuto: 'Auto',
      editBtn: 'Edit',
      deleteBtn: 'Delete',
      addRecordTitle: 'New record',
      editRecordTitle: 'Edit record',
      typeLabel: 'Type',
      ttlLabel: 'TTL (1 = Auto)',
      nameLabel: 'Name',
      namePh: '@, www, or full domain',
      nameHint: 'Use @, a subdomain, or a full domain name',
      nameHintSrv: 'SRV name must look like _service._proto.host, e.g. _http._tcp.example.com',
      contentLabel: 'Content',
      mxPriorityLabel: 'MX priority',
      proxyCheckbox: 'Enable Cloudflare proxy (orange cloud)',
      cancelBtn: 'Cancel',
      saveBtn: 'Save',
      confirmDeleteRecord: 'Delete {type} record {name}?',
      deleted: 'Deleted',
      proxySwitchedOff: 'Switched to DNS only',
      proxySwitchedOn: 'Proxy enabled',
      recordUpdated: 'Record updated',
      recordAdded: 'Record added',
      selectZoneFirst: 'Select a zone first',
      settingsTitle: 'Settings',
      accountsSectionTitle: 'Cloudflare accounts',
      accountsSectionHint: 'Save multiple account tokens and switch anytime. Tokens stay on the server.',
      manageAccountsBtn: 'Manage accounts',
      changePwdTitle: 'Change admin password',
      currentPwdLabel: 'Current password',
      newPwdLabel: 'New password',
      confirmNewPwdLabel: 'Confirm new password',
      changePwdBtn: 'Change password',
      newPwdTooShort: 'New password must be at least 6 characters',
      newPwdMismatch: 'New passwords do not match',
      pwdChanged: 'Password changed',
      accountsTitle: 'Cloudflare accounts',
      accountsEmpty: 'No accounts yet. Add one below.',
      activeBadge: 'Active',
      activateBtn: 'Switch',
      addAccount: 'Add account',
      editAccount: 'Edit account',
      accountNameLabel: 'Account name',
      accountNamePh: 'e.g. Main account',
      tokenLabel: 'API Token',
      tokenInputPh: 'Paste Cloudflare API Token',
      tokenInputPhEdit: 'Leave blank to keep current token',
      tokenHint: 'Suggested: Zone → Zone → Read; Zone → DNS → Edit (all zones). Leave blank when editing to keep the current token.',
      cancelEdit: 'Cancel edit',
      saveAccount: 'Save changes',
      accountAdded: 'Account added',
      accountUpdated: 'Account updated',
      accountDeleted: 'Account deleted',
      confirmDeleteAccount: 'Delete account "{name}"?',
      switchedTo: 'Switched to "{name}"',
      switchedAccount: 'Account switched',
      fillAccountName: 'Please enter an account name',
      fillToken: 'Please enter an API Token',
      langTitle: 'Switch language',
      themeAuto: 'Follow system',
      themeLight: 'Light',
      themeDark: 'Dark',
      themeLabel: 'Theme: {mode} (click to switch)',
      themeToast: 'Theme: {mode}',
      mxPriorityRequired: 'MX records require a priority',
      proxyToggleTitle: 'Click to toggle proxy status',
      apiBadResponse: 'Unexpected server response (HTTP {status})',
      apiRequestFailed: 'Request failed (HTTP {status})',
      noZonesPermission: 'No zones in this account. Check token permissions.'
    }
  };

  let lang = 'zh';

  function T(key, vars) {
    let s = (I18N[lang] && I18N[lang][key]) || (I18N.zh[key] || key);
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
      });
    }
    return s;
  }

  function setLang(next) {
    lang = (next === 'en') ? 'en' : 'zh';
    try { localStorage.setItem('cfdns_lang', lang); } catch (e) {}
    document.cookie = 'cfdns_lang=' + lang + '; path=/; max-age=31536000; SameSite=Lax';
    applyLang();
  }


  function esc(v) {
    return String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  let toastTimer = null;
  function toast(msg, kind) {
    const el = $('toast');
    el.textContent = msg;
    el.className = 'toast ' + (kind || 'ok');
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 3600);
  }

  function showError(el, msg) {
    el.textContent = msg;
    el.hidden = false;
  }
  function hideError(el) {
    el.textContent = '';
    el.hidden = true;
  }

  async function api(action, data) {
    const payload = Object.assign({ action: action, lang: lang }, data || {});
    const res = await fetch('cfdns.php', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-CSRF-Token': CF.csrf
      },
      body: JSON.stringify(payload)
    });
    let j = null;
    try { j = await res.json(); } catch (e) {
      throw new Error(T('apiBadResponse', { status: res.status }));
    }
    if (!res.ok || !j || !j.ok) {
      throw new Error((j && j.error) ? j.error : T('apiRequestFailed', { status: res.status }));
    }
    return j;
  }

  const state = {
    zones: [],
    zone: '',
    zoneName: '',
    records: [],
    page: 1,
    perPage: 100,
    totalPages: 1,
    totalCount: 0,
    typeFilter: '',
    editing: null,
    accounts: [],
    activeAccount: '',
    loadingZones: false,
    loadingRecords: false,
    recordsError: ''
  };

  function setView(view) {
    ['setup', 'login', 'dash'].forEach(function (v) {
      const el = $('view-' + v);
      if (el) el.hidden = (v !== view);
    });
  }

  /* ---------- 登录 / 初始化 ---------- */

  $('setup-form').addEventListener('submit', async function (e) {
    e.preventDefault();
    const err = $('setup-error');
    hideError(err);
    const p1 = $('setup-password').value;
    const p2 = $('setup-password2').value;
    const token = $('setup-token').value.trim();
    if (p1.length < 6) { showError(err, T('pwdTooShort')); return; }
    if (p1 !== p2) { showError(err, T('pwdMismatch')); return; }
    const btn = $('setup-btn');
    btn.disabled = true;
    try {
      await api('setup', { password: p1, token: token });
      location.reload();
    } catch (ex) {
      showError(err, ex.message);
      btn.disabled = false;
    }
  });

  $('login-form').addEventListener('submit', async function (e) {
    e.preventDefault();
    const err = $('login-error');
    hideError(err);
    const password = $('login-password').value;
    if (!password) { showError(err, T('enterPwd')); return; }
    const btn = $('login-btn');
    btn.disabled = true;
    try {
      await api('login', { password: password });
      location.reload();
    } catch (ex) {
      showError(err, ex.message);
      btn.disabled = false;
    }
  });

  $('btn-logout').addEventListener('click', async function () {
    try { await api('logout'); } catch (e) { /* ignore */ }
    location.reload();
  });

  /* ---------- 域名 / 记录 ---------- */

  async function loadZones(keepSelection) {
    if (state.loadingZones) return;
    state.loadingZones = true;
    const sel = $('zone-select');
    sel.disabled = true;
    const prev = keepSelection ? state.zone : '';
    try {
      const r = await api('zones');
      state.zones = r.zones || [];
      if (!state.zones.length) {
        sel.innerHTML = '<option value="">' + esc(T('zoneNoZones')) + '</option>';
        state.zone = '';
        state.records = [];
        state.recordsError = T('noZonesPermission');
        renderRecords();
        return;
      }
      sel.innerHTML = state.zones.map(function (z) {
        return '<option value="' + esc(z.id) + '">' + esc(z.name) + (z.status && z.status !== 'active' ? ' [' + esc(z.status) + ']' : '') + '</option>';
      }).join('');
      let saved = '';
      try { saved = localStorage.getItem('cfdns_zone') || ''; } catch (e) { saved = ''; }
      let pick = prev || saved;
      if (!pick || !state.zones.some(function (z) { return z.id === pick; })) {
        pick = state.zones[0].id;
      }
      state.zone = pick;
      sel.value = pick;
      try { localStorage.setItem('cfdns_zone', pick); } catch (e) {}
      state.recordsError = '';
      await loadRecords(1);
    } catch (ex) {
      sel.innerHTML = '<option value="">' + esc(T('zoneLoadFail')) + '</option>';
      state.zones = [];
      state.zone = '';
      state.records = [];
      state.recordsError = ex.message;
      renderRecords();
    } finally {
      state.loadingZones = false;
      sel.disabled = false;
    }
  }

  async function loadRecords(page) {
    if (!state.zone) {
      state.records = [];
      state.recordsError = T('emptySelectZone');
      renderRecords();
      return;
    }
    if (state.loadingRecords) return;
    state.loadingRecords = true;
    state.page = page || 1;
    state.recordsError = '';
    $('records-loading').hidden = false;
    $('records-empty').hidden = true;
    $('records-body').innerHTML = '';
    $('pager').hidden = true;
    try {
      const r = await api('records', {
        zone: state.zone,
        page: state.page,
        per_page: state.perPage,
        type: state.typeFilter
      });
      state.records = r.records || [];
      const info = r.info || {};
      state.totalPages = parseInt(info.total_pages || '1', 10) || 1;
      state.totalCount = parseInt(info.total_count || String(state.records.length), 10) || 0;
      if (info.page) state.page = parseInt(info.page, 10) || state.page;
      state.zoneName = r.zone || state.zoneName;
    } catch (ex) {
      state.records = [];
      state.recordsError = ex.message;
    } finally {
      state.loadingRecords = false;
      $('records-loading').hidden = true;
      renderRecords();
    }
  }

  function renderRecords() {
    const body = $('records-body');
    const empty = $('records-empty');
    const pager = $('pager');
    const summary = $('list-summary');

    if (state.recordsError) {
      body.innerHTML = '';
      empty.textContent = state.recordsError;
      empty.hidden = false;
      pager.hidden = true;
      summary.textContent = T('listSummary');
      return;
    }
    if (!state.records.length) {
      body.innerHTML = '';
      empty.textContent = state.zone ? T('noRecords') : T('emptySelectZone');
      empty.hidden = false;
      pager.hidden = true;
      summary.textContent = T('listSummary');
      return;
    }

    empty.hidden = true;
    const proxyTypes = ['A', 'AAAA', 'CNAME'];
    body.innerHTML = state.records.map(function (r) {
      const canProxy = proxyTypes.indexOf(r.type) !== -1;
      const proxyHtml = canProxy
        ? '<button class="pill ' + (r.proxied ? 'on' : 'off') + '" data-act="proxy" data-id="' + esc(r.id) + '" title="' + esc(T('proxyToggleTitle')) + '">' + (r.proxied ? T('proxyOn') : T('proxyOff')) + '</button>'
        : '<span class="meta-chip">' + esc(T('noProxy')) + '</span>';
      const ttl = r.ttl === 1 ? T('ttlAuto') : (r.ttl + 's');
      return '<article class="rec-card">' +
        '<div class="rec-top">' +
          '<span class="type-badge">' + esc(r.type) + '</span>' +
          '<span class="rec-name mono">' + esc(r.name) + '</span>' +
        '</div>' +
        '<div class="rec-content mono">' + esc(r.content) + '</div>' +
        '<div class="rec-meta">' + proxyHtml +
          '<span class="meta-chip">TTL ' + esc(ttl) + '</span>' +
        '</div>' +
        '<div class="rec-actions">' +
          '<button class="btn" data-act="edit" data-id="' + esc(r.id) + '">' + esc(T('editBtn')) + '</button>' +
          '<button class="btn btn-danger" data-act="del" data-id="' + esc(r.id) + '">' + esc(T('deleteBtn')) + '</button>' +
        '</div>' +
      '</article>';
    }).join('');

    summary.textContent = T('listSummaryCount', { n: state.totalCount });
    pager.hidden = false;
    $('pager-info').textContent = T('pagerInfo', { page: state.page, pages: state.totalPages, total: state.totalCount });
    $('btn-prev').disabled = state.page <= 1;
    $('btn-next').disabled = state.page >= state.totalPages;
  }

  $('records-body').addEventListener('click', function (e) {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const rec = state.records.find(function (x) { return x.id === btn.dataset.id; });
    if (!rec) return;
    const act = btn.dataset.act;
    if (act === 'edit') openRecordModal(rec);
    else if (act === 'del') deleteRecord(rec);
    else if (act === 'proxy') toggleProxy(rec, btn);
  });

  async function deleteRecord(rec) {
    if (!confirm(T('confirmDeleteRecord', { type: rec.type, name: rec.name }))) return;
    try {
      await api('delete_record', { zone: state.zone, id: rec.id });
      toast(T('deleted'));
      loadRecords(state.page);
    } catch (ex) {
      toast(ex.message, 'bad');
    }
  }

  async function toggleProxy(rec, btn) {
    btn.disabled = true;
    try {
      await api('save_record', {
        zone: state.zone,
        id: rec.id,
        type: rec.type,
        name: rec.name,
        content: rec.content,
        ttl: rec.ttl,
        priority: rec.priority,
        proxied: !rec.proxied
      });
      toast(rec.proxied ? T('proxySwitchedOff') : T('proxySwitchedOn'));
      loadRecords(state.page);
    } catch (ex) {
      toast(ex.message, 'bad');
      btn.disabled = false;
    }
  }

  $('zone-select').addEventListener('change', function () {
    state.zone = this.value;
    state.records = [];
    state.recordsError = '';
    try { localStorage.setItem('cfdns_zone', state.zone); } catch (e) {}
    loadRecords(1);
  });
  $('type-filter').addEventListener('change', function () {
    state.typeFilter = this.value;
    loadRecords(1);
  });
  $('btn-refresh-zones').addEventListener('click', function () { loadZones(true); });
  $('btn-refresh-records').addEventListener('click', function () { loadRecords(state.page); });
  $('btn-prev').addEventListener('click', function () { if (state.page > 1) loadRecords(state.page - 1); });
  $('btn-next').addEventListener('click', function () { if (state.page < state.totalPages) loadRecords(state.page + 1); });

  /* ---------- 记录弹窗 ---------- */

  const TYPE_HINTS = {
    A: { labelZh: '内容 / IPv4 地址', labelEn: 'Content / IPv4 address', hintZh: '例如 1.2.3.4', hintEn: 'e.g. 1.2.3.4', ph: '1.2.3.4' },
    AAAA: { labelZh: '内容 / IPv6 地址', labelEn: 'Content / IPv6 address', hintZh: '例如 2001:db8::1', hintEn: 'e.g. 2001:db8::1', ph: '2001:db8::1' },
    CNAME: { labelZh: '内容 / 目标域名', labelEn: 'Content / target host', hintZh: '例如 example.com', hintEn: 'e.g. example.com', ph: 'example.com' },
    TXT: { labelZh: '内容 / 文本', labelEn: 'Content / text', hintZh: 'TXT 记录文本内容', hintEn: 'TXT record text', ph: 'v=spf1 include:example.com ~all' },
    MX: { labelZh: '内容 / 邮件服务器', labelEn: 'Content / mail server', hintZh: '例如 mail.example.com，并在下方填写优先级', hintEn: 'e.g. mail.example.com — set priority below', ph: 'mail.example.com' },
    NS: { labelZh: '内容 / 名称服务器', labelEn: 'Content / nameserver', hintZh: '例如 ns1.example.com', hintEn: 'e.g. ns1.example.com', ph: 'ns1.example.com' },
    PTR: { labelZh: '内容 / 反向解析目标', labelEn: 'Content / PTR target', hintZh: '例如 host.example.com', hintEn: 'e.g. host.example.com', ph: 'host.example.com' },
    SRV: { labelZh: '内容 / 优先级 权重 端口 目标', labelEn: 'Content / priority weight port target', hintZh: '格式：优先级 权重 端口 目标，例如 10 5 8080 example.com；名称需形如 _http._tcp.example.com', hintEn: 'Format: priority weight port target, e.g. 10 5 8080 example.com; name must look like _http._tcp.example.com', ph: '10 5 8080 example.com' },
    CAA: { labelZh: '内容 / flags tag value', labelEn: 'Content / flags tag value', hintZh: '格式：flags tag value，例如 0 issue letsencrypt.org', hintEn: 'Format: flags tag value, e.g. 0 issue letsencrypt.org', ph: '0 issue letsencrypt.org' }
  };

  function updateRecordFields() {
    const type = $('rec-type').value;
    const h = TYPE_HINTS[type] || TYPE_HINTS.A;
    $('rec-content-label').textContent = (lang === 'en') ? h.labelEn : h.labelZh;
    $('rec-content-hint').textContent = (lang === 'en') ? h.hintEn : h.hintZh;
    $('rec-content').placeholder = h.ph;
    $('priority-wrap').hidden = (type !== 'MX');
    $('proxy-wrap').style.display = (['A', 'AAAA', 'CNAME'].indexOf(type) !== -1) ? '' : 'none';
    $('rec-name-hint').textContent = (type === 'SRV') ? T('nameHintSrv') : T('nameHint');
  }

  function openRecordModal(rec) {
    state.editing = rec || null;
    $('record-modal-title').textContent = rec ? T('editRecordTitle') : T('addRecordTitle');
    $('record-form').reset();
    hideError($('record-error'));
    $('rec-type').value = rec ? rec.type : 'A';
    $('rec-name').value = rec ? rec.name : '';
    $('rec-content').value = rec ? rec.content : '';
    $('rec-ttl').value = rec ? rec.ttl : 1;
    $('rec-priority').value = (rec && rec.priority !== null && rec.priority !== undefined) ? rec.priority : '';
    $('rec-proxied').checked = rec ? !!rec.proxied : false;
    updateRecordFields();
    $('record-modal').hidden = false;
    setTimeout(function () { $('rec-name').focus(); }, 40);
  }

  function closeModal(id) {
    const el = $(id);
    if (el) el.hidden = true;
  }

  $('rec-type').addEventListener('change', updateRecordFields);

  $('record-form').addEventListener('submit', async function (e) {
    e.preventDefault();
    const err = $('record-error');
    hideError(err);
    const type = $('rec-type').value;
    const payload = {
      zone: state.zone,
      type: type,
      name: $('rec-name').value.trim(),
      content: $('rec-content').value.trim(),
      ttl: parseInt($('rec-ttl').value || '1', 10) || 1
    };
    if (type === 'MX') {
      const pv = $('rec-priority').value;
      if (pv === '') { showError(err, T('mxPriorityRequired')); return; }
      payload.priority = parseInt(pv, 10);
    }
    if (['A', 'AAAA', 'CNAME'].indexOf(type) !== -1) {
      payload.proxied = $('rec-proxied').checked;
    }
    if (state.editing) payload.id = state.editing.id;
    const btn = $('rec-submit');
    btn.disabled = true;
    try {
      await api('save_record', payload);
      closeModal('record-modal');
      toast(state.editing ? T('recordUpdated') : T('recordAdded'));
      loadRecords(state.editing ? state.page : 1);
    } catch (ex) {
      showError(err, ex.message);
      btn.disabled = false;
    }
  });

  $('btn-add-record').addEventListener('click', function () {
    if (!state.zone) { toast(T('selectZoneFirst'), 'bad'); return; }
    openRecordModal(null);
  });

  /* ---------- 设置 / 账号管理 ---------- */

  function openSettings() {
    hideError($('password-error'));
    $('settings-modal').hidden = false;
  }

  $('btn-settings').addEventListener('click', openSettings);

  $('btn-settings-accounts').addEventListener('click', function () {
    closeModal('settings-modal');
    openAccounts();
  });

  function renderAccountSelect() {
    const sel = $('account-select');
    if (!state.accounts.length) {
      sel.innerHTML = '<option value="">' + esc(T('noAccountsOption')) + '</option>';
      sel.disabled = true;
      return;
    }
    sel.innerHTML = state.accounts.map(function (a) {
      return '<option value="' + esc(a.id) + '">' + esc(a.name) + '</option>';
    }).join('');
    sel.value = state.activeAccount;
    sel.disabled = false;
  }

  function renderAccounts() {
    const list = $('accounts-list');
    if (!state.accounts.length) {
      list.innerHTML = '<div class="account-empty">' + esc(T('accountsEmpty')) + '</div>';
      return;
    }
    list.innerHTML = state.accounts.map(function (a) {
      const active = a.id === state.activeAccount;
      return '<div class="account-item">' +
        '<div class="account-info">' +
          '<div class="account-name">' + esc(a.name) + (active ? ' <span class="active-badge">' + esc(T('activeBadge')) + '</span>' : '') + '</div>' +
          '<div class="account-token mono">Token ' + esc(a.token_masked) + '</div>' +
        '</div>' +
        '<div class="account-item-actions">' +
          (active ? '' : '<button type="button" class="btn btn-sm" data-account-act="activate" data-id="' + esc(a.id) + '">' + esc(T('activateBtn')) + '</button>') +
          '<button type="button" class="btn btn-sm" data-account-act="edit" data-id="' + esc(a.id) + '">' + esc(T('editBtn')) + '</button>' +
          '<button type="button" class="btn btn-sm btn-danger" data-account-act="delete" data-id="' + esc(a.id) + '">' + esc(T('deleteBtn')) + '</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function resetAccountForm() {
    $('account-id').value = '';
    $('account-name').value = '';
    $('account-token').value = '';
    $('account-form-title').textContent = T('addAccount');
    $('account-token').placeholder = T('tokenInputPh');
    $('account-cancel').hidden = true;
    $('account-save').textContent = T('addAccount');
    hideError($('account-form-error'));
  }

  async function refreshAccounts(reloadZones) {
    try {
      const r = await api('accounts');
      state.accounts = r.accounts || [];
      state.activeAccount = r.active || '';
      renderAccountSelect();
      renderAccounts();
      $('token-banner').hidden = state.accounts.length > 0;
      if (!state.accounts.length) {
        state.zone = '';
        state.zones = [];
        state.records = [];
        state.recordsError = T('noAccountRecords');
        $('zone-select').innerHTML = '<option value="">' + esc(T('noAccountsOption')) + '</option>';
        renderRecords();
      } else if (reloadZones) {
        await loadZones(false);
      }
    } catch (ex) {
      toast(ex.message, 'bad');
    }
  }

  function openAccounts() {
    hideError($('accounts-error'));
    resetAccountForm();
    renderAccounts();
    $('accounts-modal').hidden = false;
  }

  $('btn-manage-accounts').addEventListener('click', openAccounts);
  $('btn-banner-account').addEventListener('click', openAccounts);
  $('account-cancel').addEventListener('click', resetAccountForm);

  $('account-form').addEventListener('submit', async function (e) {
    e.preventDefault();
    const err = $('account-form-error');
    hideError(err);
    const id = $('account-id').value;
    const name = $('account-name').value.trim();
    const token = $('account-token').value.trim();
    if (!name) { showError(err, T('fillAccountName')); return; }
    if (!id && !token) { showError(err, T('fillToken')); return; }
    const btn = $('account-save');
    btn.disabled = true;
    try {
      if (id) {
        const payload = { id: id, name: name };
        if (token) payload.token = token;
        await api('account_update', payload);
        toast(T('accountUpdated'));
      } else {
        await api('account_add', { name: name, token: token });
        toast(T('accountAdded'));
      }
      resetAccountForm();
      await refreshAccounts(true);
      renderAccounts();
      btn.disabled = false;
    } catch (ex) {
      showError(err, ex.message);
      btn.disabled = false;
    }
  });

  $('accounts-list').addEventListener('click', async function (e) {
    const btn = e.target.closest('[data-account-act]');
    if (!btn) return;
    const act = btn.getAttribute('data-account-act');
    const id = btn.getAttribute('data-id');
    const acc = state.accounts.find(function (a) { return a.id === id; });
    if (!acc) return;
    if (act === 'edit') {
      $('account-id').value = acc.id;
      $('account-name').value = acc.name;
      $('account-token').value = '';
      $('account-token').placeholder = T('tokenInputPhEdit');
      $('account-form-title').textContent = T('editAccount');
      $('account-cancel').hidden = false;
      $('account-save').textContent = T('saveAccount');
      hideError($('account-form-error'));
      $('account-name').focus();
      return;
    }
    if (act === 'activate') {
      btn.disabled = true;
      try {
        await api('account_set_active', { id: id });
        toast(T('switchedTo', { name: acc.name }));
        await refreshAccounts(true);
      } catch (ex) {
        toast(ex.message, 'bad');
        btn.disabled = false;
      }
      return;
    }
    if (act === 'delete') {
      if (!confirm(T('confirmDeleteAccount', { name: acc.name }))) return;
      btn.disabled = true;
      try {
        await api('account_delete', { id: id });
        toast(T('accountDeleted'));
        if ($('account-id').value === id) resetAccountForm();
        await refreshAccounts(true);
      } catch (ex) {
        toast(ex.message, 'bad');
        btn.disabled = false;
      }
    }
  });

  $('account-select').addEventListener('change', async function () {
    const id = this.value;
    if (!id || id === state.activeAccount) return;
    this.disabled = true;
    try {
      await api('account_set_active', { id: id });
      state.activeAccount = id;
      toast(T('switchedAccount'));
      await refreshAccounts(true);
    } catch (ex) {
      toast(ex.message, 'bad');
      renderAccountSelect();
    } finally {
      $('account-select').disabled = false;
    }
  });

  $('password-form').addEventListener('submit', async function (e) {
    e.preventDefault();
    const err = $('password-error');
    hideError(err);
    const current = $('pwd-current').value;
    const n1 = $('pwd-new').value;
    const n2 = $('pwd-new2').value;
    if (n1.length < 6) { showError(err, T('newPwdTooShort')); return; }
    if (n1 !== n2) { showError(err, T('newPwdMismatch')); return; }
    const btn = $('password-save');
    btn.disabled = true;
    try {
      await api('change_password', { current: current, new_password: n1 });
      $('pwd-current').value = '';
      $('pwd-new').value = '';
      $('pwd-new2').value = '';
      toast(T('pwdChanged'));
      btn.disabled = false;
    } catch (ex) {
      showError(err, ex.message);
      btn.disabled = false;
    }
  });

  /* ---------- 弹窗关闭 ---------- */

  document.querySelectorAll('[data-close]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      closeModal(btn.getAttribute('data-close'));
    });
  });
  document.querySelectorAll('.modal').forEach(function (m) {
    m.addEventListener('click', function (e) {
      if (e.target === m) m.hidden = true;
    });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeModal('record-modal');
      closeModal('settings-modal');
      closeModal('accounts-modal');
    }
  });

  /* ---------- 多语言应用 ---------- */

  function themeModeName(mode) {
    return mode === 'light' ? T('themeLight') : (mode === 'dark' ? T('themeDark') : T('themeAuto'));
  }
  function updateThemeButtons() {
    if (!window.__cfdnsTheme) return;
    var mode = window.__cfdnsTheme.getMode();
    var label = T('themeLabel', { mode: themeModeName(mode) });
    document.querySelectorAll('.theme-toggle').forEach(function (btn) {
      btn.title = label;
      btn.setAttribute('aria-label', label);
    });
  }

  function applyLang() {
    document.documentElement.lang = (lang === 'en') ? 'en' : 'zh-CN';
    document.title = T('docTitle');
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      const key = el.getAttribute('data-i18n');
      const val = T(key);
      if (val) el.textContent = val;
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (el) {
      const val = T(el.getAttribute('data-i18n-ph'));
      if (val) el.setAttribute('placeholder', val);
    });
    document.querySelectorAll('[data-i18n-title]').forEach(function (el) {
      const val = T(el.getAttribute('data-i18n-title'));
      if (val) el.setAttribute('title', val);
    });
    if (window.__cfdnsTheme) {
      window.__cfdnsTheme.apply();
      updateThemeButtons();
    }
    if (state.accounts.length || $('account-select')) {
      renderAccountSelect();
      renderAccounts();
    }
    renderRecords();
    if (!$('record-modal').hidden) {
      $('record-modal-title').textContent = state.editing ? T('editRecordTitle') : T('addRecordTitle');
    }
    updateRecordFields();
    const aid = $('account-id').value;
    if (aid) {
      $('account-form-title').textContent = T('editAccount');
      $('account-token').placeholder = T('tokenInputPhEdit');
      $('account-cancel').hidden = false;
      $('account-save').textContent = T('saveAccount');
    } else {
      $('account-form-title').textContent = T('addAccount');
      $('account-token').placeholder = T('tokenInputPh');
      $('account-cancel').hidden = true;
      $('account-save').textContent = T('addAccount');
    }
  }

  document.querySelectorAll('.theme-toggle').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (!window.__cfdnsTheme) return;
      var mode = window.__cfdnsTheme.cycle();
      updateThemeButtons();
      toast(T('themeToast', { mode: themeModeName(mode) }));
    });
  });

  /* ---------- 启动 ---------- */

  setView(CF.view || 'login');
  applyLang();
  if (CF.view === 'dash') {
    refreshAccounts(true);
  }
})();
</script>
</body>
</html>
