<?php
/* CR Lycée-Collège : copie sur LWS de l'application publiée sur GitHub (dépôt public konanremis-crypto/cr-lycee-college).
   Appelé après chaque mise à jour et par une tâche cron. Ne touche qu'aux fichiers de l'application ; les données sont dans Firebase. */
header('Content-Type: text/plain; charset=utf-8'); header('Cache-Control: no-store');
@set_time_limit(120);
$dir = __DIR__; $depot = 'konanremis-crypto/cr-lycee-college';
function lire($u) {
  if (function_exists('curl_init')) { $c = curl_init($u); curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => 1, CURLOPT_FOLLOWLOCATION => 1, CURLOPT_TIMEOUT => 60, CURLOPT_USERAGENT => 'cr-lycee-college-lws']); $r = curl_exec($c); $ok = curl_getinfo($c, CURLINFO_HTTP_CODE) == 200; curl_close($c); return $ok ? $r : false; }
  return @file_get_contents($u);
}
$v = @fopen($dir . '/.maj.verrou', 'c'); if (!$v || !flock($v, LOCK_EX | LOCK_NB)) exit("Déjà en cours.\n");
$api = lire("https://api.github.com/repos/$depot/commits/main"); $sha = $api ? (json_decode($api, true)['sha'] ?? '') : '';
$avant = @file_get_contents($dir . '/.maj.sha');
if ($sha && $sha === trim((string)$avant) && !isset($_GET['force'])) exit("Déjà à jour ($sha).\n");
$zip = lire("https://codeload.github.com/$depot/zip/" . ($sha ?: 'refs/heads/main'));
if (!$zip) exit("Téléchargement impossible.\n");
$t = tempnam(sys_get_temp_dir(), 'cr'); file_put_contents($t, $zip);
$z = new ZipArchive(); if ($z->open($t) !== true) { unlink($t); exit("Archive illisible.\n"); }
$exclus = ['README.md', 'REPRISE.md', 'firestore.rules', '.gitignore'];
$n = 0; $dernier = null;
for ($i = 0; $i < $z->numFiles; $i++) {
  $nom = $z->getNameIndex($i); $p = explode('/', $nom, 2); $rel = $p[1] ?? '';
  if ($rel === '' || strpos($rel, '/') !== false || in_array($rel, $exclus, true) || $rel[0] === '.') continue;
  $data = $z->getFromIndex($i); if ($data === false) continue;
  if ($rel === 'version.json') { $dernier = $data; continue; }
  file_put_contents("$dir/$rel.tmp", $data); rename("$dir/$rel.tmp", "$dir/$rel"); $n++;
}
if ($dernier !== null) { file_put_contents("$dir/version.json.tmp", $dernier); rename("$dir/version.json.tmp", "$dir/version.json"); $n++; }
$z->close(); unlink($t);
if ($sha) file_put_contents($dir . '/.maj.sha', $sha);
echo "Mis à jour : $n fichiers (" . ($sha ?: 'main') . ").\n";
