/* CFDNS Admin — Cloudflare Workers edition
 * 单文件 Worker：页面 + API + KV 配置
 * 绑定 KV 命名空间变量 CFDNS_KV
 */
const HTML_HEAD = "<!DOCTYPE html>\n<html lang=\"zh-CN\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<meta name=\"theme-color\" content=\"#0b1120\">\n<title>Cloudflare DNS 管理</title>\n<style>\n:root{\n  --bg:#070d1a; --card:#111b30; --card2:#15213a;\n  --border:rgba(148,163,184,.14); --border2:rgba(148,163,184,.24);\n  --text:#eef4ff; --muted:#8b9bb4;\n  --accent:#f6821f; --accent2:#ffb15c;\n  --green:#22c55e; --danger:#ef4444;\n  --radius:16px;\n}\n*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}\nhtml,body{margin:0;padding:0}\nbody{\n  min-height:100vh;color:var(--text);\n  background:\n    radial-gradient(700px 420px at 85% -10%,rgba(246,130,31,.15),transparent 60%),\n    radial-gradient(700px 420px at 0% 10%,rgba(59,130,246,.12),transparent 55%),\n    var(--bg);\n  background-attachment:fixed;\n  font-family:system-ui,-apple-system,\"Segoe UI\",Roboto,\"PingFang SC\",\"Microsoft YaHei\",sans-serif;\n  font-size:15px;line-height:1.55;\n  -webkit-font-smoothing:antialiased;\n}\n[hidden]{display:none!important}\nbutton,input,select,textarea{font:inherit}\na{color:var(--accent2);text-decoration:none}\n\n/* 按钮与表单 */\n.btn{\n  display:inline-flex;align-items:center;justify-content:center;gap:6px;\n  min-height:44px;padding:10px 16px;border-radius:11px;\n  border:1px solid var(--border2);background:rgba(255,255,255,.04);\n  color:var(--text);cursor:pointer;white-space:nowrap;\n  transition:transform .12s ease,background .15s ease,border-color .15s ease;\n}\n.btn:hover{background:rgba(255,255,255,.09)}\n.btn:active{transform:scale(.97)}\n.btn:disabled{opacity:.5;cursor:not-allowed}\n.btn-primary{\n  background:linear-gradient(135deg,var(--accent),var(--accent2));\n  border-color:transparent;color:#1a1205;font-weight:700;\n  box-shadow:0 8px 20px rgba(246,130,31,.22);\n}\n.btn-primary:hover{background:linear-gradient(135deg,var(--accent),var(--accent2));filter:brightness(1.07)}\n.btn-danger{background:rgba(239,68,68,.12);border-color:rgba(239,68,68,.35);color:#fca5a5}\n.btn-danger:hover{background:rgba(239,68,68,.22)}\n.btn-sm{min-height:38px;padding:7px 13px;font-size:13px;border-radius:10px}\n.btn-icon{width:44px;padding:0;min-height:44px;font-size:18px}\n.muted{color:var(--muted)}\n.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;word-break:break-all}\nlabel{display:block;font-size:12.5px;color:#b9c7da;margin-bottom:6px;font-weight:600}\ninput[type=text],input[type=password],input[type=number],select,textarea{\n  width:100%;min-height:46px;padding:10px 13px;border-radius:11px;\n  border:1px solid #2c3a52;background:#0b1425;color:var(--text);outline:none;\n  transition:border-color .15s ease,box-shadow .15s ease;\n}\ninput:focus,select:focus,textarea:focus{border-color:var(--accent);box-shadow:0 0 0 3px rgba(246,130,31,.16)}\ntextarea{resize:vertical;min-height:84px;line-height:1.5}\nselect{appearance:none;-webkit-appearance:none;\n  background-image:linear-gradient(45deg,transparent 50%,#8b9bb4 50%),linear-gradient(135deg,#8b9bb4 50%,transparent 50%);\n  background-position:calc(100% - 17px) 50%,calc(100% - 12px) 50%;\n  background-size:5px 5px,5px 5px;background-repeat:no-repeat;padding-right:34px;\n}\n.field{margin-bottom:14px}\n.hint{font-size:12px;color:var(--muted);margin-top:6px;line-height:1.5}\n.form-error{background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.35);color:#fca5a5;padding:9px 11px;border-radius:10px;font-size:13px;margin-bottom:12px}\n.banner{background:rgba(246,130,31,.12);border:1px solid rgba(246,130,31,.35);color:#fed7aa;padding:11px 14px;border-radius:12px;margin-bottom:12px;font-size:13px}\n\n/* 品牌与登录页 */\n.brand{display:flex;align-items:center;gap:10px;min-width:0}\n.brand-logo{\n  width:38px;height:38px;border-radius:11px;flex:none;\n  background:linear-gradient(135deg,var(--accent),var(--accent2));\n  display:flex;align-items:center;justify-content:center;color:#1a1205;font-weight:900;\n  box-shadow:0 6px 16px rgba(246,130,31,.25);\n}\n.brand h1{font-size:17px;margin:0;font-weight:750;letter-spacing:.01em;white-space:nowrap;min-width:0;overflow:hidden;text-overflow:ellipsis}\n.auth-wrap{min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px 18px}\n.auth-card{\n  width:100%;max-width:400px;background:linear-gradient(180deg,rgba(255,255,255,.03),transparent) var(--card);\n  border:1px solid var(--border);border-radius:20px;padding:28px 22px 24px;\n  box-shadow:0 24px 60px rgba(0,0,0,.35);\n}\n.auth-card .brand{justify-content:center;margin-bottom:18px}\n.auth-card .brand h1{font-size:20px}\n.auth-card .sub{color:var(--muted);font-size:13px;margin:0 0 22px;text-align:center}\n.auth-card .btn{width:100%;min-height:48px;font-size:15px}\n.auth-foot{margin-top:18px;text-align:center;font-size:12px;color:var(--muted)}\n\n/* 主界面布局 */\n.wrap{max-width:960px;margin:0 auto;padding:0 14px calc(36px + env(safe-area-inset-bottom))}\n.topbar{\n  position:sticky;top:0;z-index:30;\n  display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;row-gap:8px;\n  margin:0 -14px 12px;padding:12px 14px 10px;\n  background:linear-gradient(180deg,rgba(7,13,26,.97) 72%,rgba(7,13,26,0));\n  backdrop-filter:blur(12px);\n}\n.topbar .brand{flex:1 1 auto;min-width:0;overflow:hidden}\n.top-actions{display:flex;gap:8px;flex:none;margin-left:auto}\n.top-actions .btn{min-height:38px;padding:7px 12px;font-size:13px}\n.card{\n  background:linear-gradient(180deg,rgba(255,255,255,.025),transparent) var(--card);\n  border:1px solid var(--border);border-radius:var(--radius);\n}\n.zone-card{padding:12px;margin-bottom:12px;display:flex;flex-direction:column;gap:10px}\n.zone-row{display:flex;gap:8px;align-items:center}\n.zone-row select{flex:1;min-width:0}\n.zone-tools{display:flex;gap:8px;align-items:center}\n.zone-tools select{width:auto;flex:none;min-width:104px}\n.zone-tools .btn-add{flex:1;min-height:46px;font-size:15px}\n.list-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 2px 10px;font-size:13px;color:var(--muted)}\n\n/* 记录卡片 */\n.record-list{display:grid;grid-template-columns:1fr;gap:10px}\n.rec-card{\n  background:linear-gradient(180deg,rgba(255,255,255,.025),transparent) var(--card);\n  border:1px solid var(--border);border-radius:15px;padding:13px 14px;\n  display:flex;flex-direction:column;gap:9px;min-width:0;\n  transition:border-color .15s ease;\n}\n.rec-card:hover{border-color:var(--border2)}\n.rec-top{display:flex;align-items:center;gap:8px;min-width:0}\n.type-badge{\n  display:inline-flex;align-items:center;justify-content:center;flex:none;\n  min-width:46px;padding:3px 8px;border-radius:8px;font-size:11px;font-weight:800;\n  background:rgba(246,130,31,.14);color:#ffb15c;border:1px solid rgba(246,130,31,.3);\n  letter-spacing:.02em;\n}\n.rec-name{font-weight:650;font-size:13.5px;flex:1;min-width:0;overflow-wrap:anywhere;line-height:1.45}\n.rec-content{\n  color:#c7d3e4;font-size:12.5px;overflow-wrap:anywhere;line-height:1.5;\n  background:rgba(2,6,16,.42);border:1px solid rgba(148,163,184,.08);\n  border-radius:10px;padding:8px 10px;\n}\n.rec-meta{display:flex;align-items:center;gap:7px;flex-wrap:wrap}\n.meta-chip{\n  display:inline-flex;align-items:center;min-height:30px;padding:3px 10px;border-radius:999px;\n  font-size:12px;color:var(--muted);background:rgba(255,255,255,.03);\n  border:1px solid var(--border);\n}\n.pill{\n  display:inline-flex;align-items:center;gap:6px;min-height:30px;padding:3px 11px;\n  border-radius:999px;font-size:12px;font-weight:650;cursor:pointer;\n  border:1px solid var(--border2);background:rgba(255,255,255,.03);color:#c7d3e4;\n  transition:background .15s ease;\n}\n.pill::before{content:\"\";width:6px;height:6px;border-radius:50%;background:currentColor}\n.pill.on{background:rgba(246,130,31,.16);border-color:rgba(246,130,31,.5);color:#ffb15c}\n.pill.off:hover{background:rgba(255,255,255,.07)}\n.pill:disabled{opacity:.6;cursor:wait}\n.rec-actions{display:flex;gap:8px;margin-top:1px}\n.rec-actions .btn{flex:1;min-height:40px;font-size:13px}\n\n.empty{padding:44px 18px;text-align:center;color:var(--muted);font-size:14px}\n.pager{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 2px 2px;flex-wrap:wrap;font-size:13px;color:var(--muted)}\n.pager .btns{display:flex;gap:8px;margin-left:auto}\n.pager .btn{min-width:86px}\n.spinner{width:18px;height:18px;border-radius:50%;border:2px solid rgba(255,255,255,.18);border-top-color:var(--accent);display:inline-block;animation:spin .8s linear infinite;vertical-align:middle}\n@keyframes spin{to{transform:rotate(360deg)}}\n\n/* 弹窗 */\n.modal{\n  position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;\n  padding:18px;background:rgba(2,6,16,.72);backdrop-filter:blur(6px);\n}\n.modal-card{\n  width:100%;max-width:540px;max-height:88vh;overflow-y:auto;\n  background:#101a2e;border:1px solid var(--border2);border-radius:18px;\n  padding:20px;box-shadow:0 30px 80px rgba(0,0,0,.5);\n}\n.modal-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:16px}\n.modal-head h2{margin:0;font-size:16px;font-weight:750}\n.icon-x{background:transparent;border:0;color:var(--muted);font-size:24px;line-height:1;cursor:pointer;padding:4px 8px;border-radius:8px}\n.icon-x:hover{color:#fff;background:rgba(255,255,255,.06)}\n.row2{display:grid;grid-template-columns:1fr 1fr;gap:12px}\n.inline-check{display:flex;align-items:center;gap:10px;cursor:pointer;user-select:none;font-weight:500;color:var(--text);font-size:14px}\n.inline-check input{width:18px;height:18px;accent-color:var(--accent);margin:0;flex:none}\n.section-title{font-size:12px;font-weight:750;color:#cbd5e1;text-transform:uppercase;letter-spacing:.05em;margin:18px 0 10px;padding-top:14px;border-top:1px solid var(--border)}\n.section-title:first-child{border-top:0;padding-top:0;margin-top:0}\n.token-state{font-size:12px;margin-left:6px;text-transform:none;letter-spacing:0}\n.modal-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}\n.modal-actions .btn{min-width:96px}\n\n/* 提示 */\n.toast{\n  position:fixed;left:50%;bottom:calc(20px + env(safe-area-inset-bottom));transform:translateX(-50%);\n  z-index:99;max-width:calc(100% - 32px);padding:11px 16px;border-radius:12px;font-size:13px;\n  background:#1d2b44;border:1px solid var(--border2);color:var(--text);text-align:center;\n  box-shadow:0 12px 30px rgba(0,0,0,.45);\n}\n.toast.bad{background:#3b1218;border-color:rgba(239,68,68,.45);color:#fecaca}\n.toast.ok{border-color:rgba(34,197,94,.4)}\n\n/* 手机适配 */\n@media (min-width:760px){\n  .record-list{grid-template-columns:repeat(auto-fill,minmax(380px,1fr))}\n  .zone-card{flex-direction:row;align-items:center;flex-wrap:wrap}\n  .zone-row{flex:1;min-width:240px}\n  .zone-tools{flex:none}\n}\n@media (max-width:640px){\n  body{font-size:15px}\n  input[type=text],input[type=password],input[type=number],select,textarea{font-size:16px}\n  .wrap{padding:0 12px calc(32px + env(safe-area-inset-bottom))}\n  .topbar{margin:0 -12px 10px;padding:10px 12px 8px;row-gap:8px}\n  .brand-logo{width:32px;height:32px}\n  .brand h1{font-size:15px}\n  .top-actions{gap:6px}\n  .top-actions .btn{min-height:36px;padding:6px 9px;font-size:12.5px}\n  .zone-card{padding:10px;gap:8px}\n  .zone-tools .btn-add{min-height:44px}\n  .rec-card{padding:12px}\n  .pager{flex-direction:column;align-items:stretch;text-align:center}\n  .pager .btns{width:100%;margin-left:0}\n  .pager .btn{flex:1}\n  .modal{padding:0;align-items:flex-end}\n  .modal-card{\n    max-width:none;width:100%;max-height:92dvh;border-radius:22px 22px 0 0;\n    padding:8px 16px calc(18px + env(safe-area-inset-bottom));border-bottom:0;\n    animation:sheetIn .22s ease;\n  }\n  .modal-card::before{content:\"\";display:block;width:40px;height:4px;border-radius:999px;background:rgba(148,163,184,.35);margin:2px auto 12px}\n  .modal-actions{flex-direction:row-reverse}\n  .modal-actions .btn{flex:1}\n  .row2{grid-template-columns:1fr}\n  .auth-wrap{padding:20px 16px}\n  .auth-card{padding:26px 20px 22px}\n}\n@keyframes sheetIn{from{transform:translateY(24px);opacity:0}to{transform:translateY(0);opacity:1}}\n\n/* 多账号 */\n.banner{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}\n.account-card{padding:10px 12px;margin-bottom:10px}\n.account-row{display:flex;align-items:center;gap:8px}\n.account-row .lbl{font-size:13px;color:var(--muted);flex:none}\n.account-row select{flex:1;min-width:0;min-height:42px}\n.account-row .btn{flex:none}\n.account-list{display:flex;flex-direction:column;gap:8px;margin-bottom:4px}\n.account-item{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:rgba(255,255,255,.03);border:1px solid var(--border);border-radius:12px;padding:10px 12px}\n.account-info{min-width:0;flex:1}\n.account-name{font-weight:650;font-size:14px;display:flex;align-items:center;gap:7px;flex-wrap:wrap}\n.account-token{font-size:11.5px;margin-top:3px;color:var(--muted)}\n.active-badge{font-size:10.5px;font-weight:700;color:#ffb15c;background:rgba(246,130,31,.16);border:1px solid rgba(246,130,31,.4);border-radius:999px;padding:1px 7px}\n.account-item-actions{display:flex;gap:6px;flex:none;flex-wrap:wrap}\n.account-item-actions .btn{min-height:34px;padding:5px 10px}\n.account-empty{padding:16px;text-align:center;color:var(--muted);font-size:13px;border:1px dashed var(--border2);border-radius:12px}\n\n.auth-card .auth-top{display:flex;justify-content:flex-end;margin:-4px -4px 2px 0}\n.auth-card .lang-toggle{position:static;min-height:32px;padding:4px 10px;font-size:12px;border-radius:999px}\n\n/* 主题切换按钮（跟随系统 / 浅色 / 深色） */\n.btn.theme-toggle{\n  width:38px;min-width:38px;min-height:38px;padding:0;flex:none;\n  display:inline-flex;align-items:center;justify-content:center;\n}\n.btn.theme-toggle svg{width:18px;height:18px;display:block}\n.auth-card .auth-top{display:flex;justify-content:flex-end;align-items:center;gap:6px;margin:-4px -4px 2px 0}\n.auth-card .theme-toggle{width:32px;min-width:32px;min-height:32px;height:32px}\n.auth-card .theme-toggle svg{width:16px;height:16px}\n@media (max-width:640px){\n  .top-actions .btn.theme-toggle{width:36px;min-width:36px;min-height:36px;padding:0}\n}\n\n/* 浅色主题 */\nhtml[data-theme=\"light\"] {\n  --bg: #f3f6fb;\n  --card: #ffffff;\n  --card2: #f1f5fb;\n  --border: rgba(15, 23, 42, .12);\n  --border2: rgba(15, 23, 42, .22);\n  --text: #162033;\n  --muted: #64748b;\n  --accent: #ea7108;\n  --accent2: #f59e0b;\n  --green: #16a34a;\n  --danger: #dc2626;\n}\nhtml[data-theme=\"light\"] body {\n  color: var(--text);\n  background:\n    radial-gradient(700px 420px at 85% -10%, rgba(246, 130, 31, .12), transparent 60%),\n    radial-gradient(700px 420px at 0% 10%, rgba(59, 130, 246, .10), transparent 55%),\n    var(--bg);\n}\nhtml[data-theme=\"light\"] a { color: #c2410c; }\nhtml[data-theme=\"light\"] .topbar {\n  background: linear-gradient(180deg, rgba(243, 246, 251, .97) 72%, rgba(243, 246, 251, 0));\n}\nhtml[data-theme=\"light\"] .card,\nhtml[data-theme=\"light\"] .auth-card,\nhtml[data-theme=\"light\"] .rec-card {\n  background: #ffffff;\n  box-shadow: 0 8px 24px rgba(15, 23, 42, .06);\n}\nhtml[data-theme=\"light\"] .btn {\n  background: #ffffff;\n  border-color: #cbd5e1;\n  color: #162033;\n}\nhtml[data-theme=\"light\"] .btn:hover { background: #f1f5f9; }\nhtml[data-theme=\"light\"] .btn-primary {\n  color: #1a1205;\n  background: linear-gradient(135deg, #f6821f, #fb923c);\n  border-color: transparent;\n}\nhtml[data-theme=\"light\"] .btn-primary:hover { background: linear-gradient(135deg, #f6821f, #fb923c); }\nhtml[data-theme=\"light\"] .btn-danger {\n  background: #fef2f2;\n  border-color: #fecaca;\n  color: #b91c1c;\n}\nhtml[data-theme=\"light\"] .btn-danger:hover { background: #fee2e2; }\nhtml[data-theme=\"light\"] label { color: #475569; }\nhtml[data-theme=\"light\"] input[type=text],\nhtml[data-theme=\"light\"] input[type=password],\nhtml[data-theme=\"light\"] input[type=number],\nhtml[data-theme=\"light\"] select,\nhtml[data-theme=\"light\"] textarea {\n  background: #f8fafc;\n  border-color: #cbd5e1;\n  color: #162033;\n}\nhtml[data-theme=\"light\"] input:focus,\nhtml[data-theme=\"light\"] select:focus,\nhtml[data-theme=\"light\"] textarea:focus {\n  border-color: var(--accent);\n  box-shadow: 0 0 0 3px rgba(246, 130, 31, .16);\n}\nhtml[data-theme=\"light\"] .rec-content {\n  background: #f8fafc;\n  border-color: rgba(15, 23, 42, .08);\n  color: #334155;\n}\nhtml[data-theme=\"light\"] .type-badge {\n  color: #c2410c;\n  background: rgba(246, 130, 31, .12);\n  border-color: rgba(246, 130, 31, .28);\n}\nhtml[data-theme=\"light\"] .pill {\n  background: #ffffff;\n  border-color: var(--border2);\n  color: #334155;\n}\nhtml[data-theme=\"light\"] .pill.on {\n  color: #c2410c;\n  background: rgba(246, 130, 31, .13);\n  border-color: rgba(246, 130, 31, .45);\n}\nhtml[data-theme=\"light\"] .meta-chip { background: #f1f5f9; color: #64748b; }\nhtml[data-theme=\"light\"] .active-badge {\n  color: #c2410c;\n  background: rgba(246, 130, 31, .12);\n  border-color: rgba(246, 130, 31, .35);\n}\nhtml[data-theme=\"light\"] .section-title { color: #475569; }\nhtml[data-theme=\"light\"] .banner {\n  color: #9a3412;\n  background: #fff7ed;\n  border-color: #fed7aa;\n}\nhtml[data-theme=\"light\"] .form-error {\n  background: #fef2f2;\n  border-color: #fecaca;\n  color: #b91c1c;\n}\nhtml[data-theme=\"light\"] .modal { background: rgba(15, 23, 42, .38); }\nhtml[data-theme=\"light\"] .modal-card {\n  background: #ffffff;\n  border-color: var(--border2);\n  box-shadow: 0 24px 60px rgba(15, 23, 42, .22);\n}\nhtml[data-theme=\"light\"] .icon-x:hover { color: #162033; background: #f1f5f9; }\nhtml[data-theme=\"light\"] .toast {\n  background: #ffffff;\n  border-color: #cbd5e1;\n  color: #162033;\n  box-shadow: 0 12px 30px rgba(15, 23, 42, .18);\n}\nhtml[data-theme=\"light\"] .toast.bad {\n  background: #fef2f2;\n  border-color: #fecaca;\n  color: #b91c1c;\n}\nhtml[data-theme=\"light\"] .account-item { background: #f8fafc; }\nhtml[data-theme=\"light\"] .account-empty { border-color: var(--border2); }\nhtml[data-theme=\"light\"] .pager { color: #64748b; }\nhtml[data-theme=\"light\"] .list-head { color: #64748b; }\n\n</style>\n<script>\n(function () {\n  'use strict';\n  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;\n  var hostTheme = null;\n  var mode = 'auto';\n  var ICONS = {\n    auto: '<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"8\"/><path d=\"M12 4a8 8 0 0 1 0 16z\" fill=\"currentColor\" stroke=\"none\"/></svg>',\n    light: '<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2M12 20v2M4 12H2M22 12h-2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M19.07 4.93l-1.41 1.41M6.34 17.66l-1.41 1.41\"/></svg>',\n    dark: '<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z\"/></svg>'\n  };\n  try {\n    var saved = localStorage.getItem('cfdns_theme');\n    if (saved === 'auto' || saved === 'light' || saved === 'dark') mode = saved;\n  } catch (e) {}\n  function systemTheme() {\n    if (hostTheme === 'light' || hostTheme === 'dark') return hostTheme;\n    return (mq && mq.matches) ? 'light' : 'dark';\n  }\n  function effectiveTheme() { return mode === 'auto' ? systemTheme() : mode; }\n  function apply() {\n    var theme = effectiveTheme();\n    document.documentElement.setAttribute('data-theme', theme);\n    var meta = document.querySelector('meta[name=\"theme-color\"]');\n    if (meta) meta.setAttribute('content', theme === 'light' ? '#f3f7fb' : '#0b1120');\n    var buttons = document.querySelectorAll('.theme-toggle');\n    for (var i = 0; i < buttons.length; i++) {\n      buttons[i].innerHTML = ICONS[mode];\n      buttons[i].setAttribute('data-mode', mode);\n    }\n  }\n  function setMode(next) {\n    mode = (next === 'light' || next === 'dark' || next === 'auto') ? next : 'auto';\n    try { localStorage.setItem('cfdns_theme', mode); } catch (e) {}\n    apply();\n    return mode;\n  }\n  function cycle() {\n    return setMode(mode === 'auto' ? 'light' : (mode === 'light' ? 'dark' : 'auto'));\n  }\n  function setHostTheme(theme) {\n    if (theme === 'light' || theme === 'dark') {\n      hostTheme = theme;\n      apply();\n    }\n  }\n  window.__cfdnsTheme = {\n    getMode: function () { return mode; },\n    getTheme: effectiveTheme,\n    getSystemTheme: systemTheme,\n    setMode: setMode,\n    cycle: cycle,\n    setHostTheme: setHostTheme,\n    apply: apply\n  };\n  if (mq) {\n    var onChange = function () { apply(); };\n    if (mq.addEventListener) mq.addEventListener('change', onChange);\n    else if (mq.addListener) mq.addListener(onChange);\n  }\n  document.addEventListener('DOMContentLoaded', apply);\n  apply();\n})();\n</script>\n<style id=\"fnos-overrides\">\n/* fnOS 应用专用样式：隐藏英文语言切换按钮 + GitHub 仓库图标链接 */\n#lang-toggle-top, .auth-lang { display: none !important; }\n\n.btn.gh-link {\n  width: 38px;\n  min-width: 38px;\n  min-height: 38px;\n  padding: 0;\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  flex: none;\n}\n.btn.gh-link svg { width: 18px; height: 18px; fill: currentColor; display: block; }\n.top-actions .btn.gh-link { width: 38px; min-height: 38px; padding: 0; }\n.auth-gh { display: flex; justify-content: center; align-items: center; gap: 5px; margin-top: 4px; }\n.gh-inline { display: inline-flex; align-items: center; gap: 5px; color: var(--accent2); text-decoration: none; }\n.gh-inline svg { width: 14px; height: 14px; fill: currentColor; display: block; }\nhtml[data-theme=\"light\"] .gh-inline { color: #c2410c; }\n@media (max-width: 640px) {\n  .top-actions .btn.gh-link { width: 36px; min-width: 36px; min-height: 36px; }\n}\n\n</style>\n<script type=\"module\">\nimport { TrimApp } from './sdk.js';\n(function () {\n  var sdk = null;\n  try { sdk = new TrimApp(); } catch (e) { sdk = null; }\n\n  var applyHost = function (theme) {\n    if ((theme === 'light' || theme === 'dark') && window.__cfdnsTheme) {\n      window.__cfdnsTheme.setHostTheme(theme);\n    }\n  };\n  var refresh = async function () {\n    if (!sdk) return false;\n    try {\n      var cfg = await sdk.getPlatformConfig();\n      if (cfg && (cfg.theme === 'light' || cfg.theme === 'dark')) {\n        applyHost(cfg.theme);\n        return true;\n      }\n    } catch (e) {}\n    return false;\n  };\n\n  if (sdk) {\n    refresh();\n    // Web 宿主环境支持监听系统主题实时切换；手动模式不会被系统主题覆盖\n    if (sdk.isWeb === true && sdk.isStandaloneWeb === false) {\n      try {\n        var p = sdk.$on('os/theme', applyHost);\n        if (p && typeof p.catch === 'function') p.catch(function () {});\n      } catch (e) {}\n    }\n    // 移动端 App 内嵌页 / 独立浏览器：回到前台时重新读取一次宿主主题\n    document.addEventListener('visibilitychange', function () {\n      if (!document.hidden) refresh();\n    });\n    window.addEventListener('focus', function () { refresh(); });\n  }\n\n  // GitHub 链接：优先通过宿主打开系统浏览器，失败则回退新窗口\n  document.addEventListener('click', function (e) {\n    var a = e.target && e.target.closest ? e.target.closest('a.gh-link') : null;\n    if (!a) return;\n    e.preventDefault();\n    var url = a.href;\n    var fallback = function () { window.open(url, '_blank', 'noopener'); };\n    try {\n      if (sdk && typeof sdk.openURL === 'function') {\n        var r = sdk.openURL(url, '_blank');\n        if (r && typeof r.catch === 'function') r.catch(fallback);\n      } else {\n        fallback();\n      }\n    } catch (err) {\n      fallback();\n    }\n  });\n})();\n</script>\n\n<link rel=\"icon\" type=\"image/png\" href=\"data:image/png;base64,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\">\n</head>\n<body>\n<div id=\"toast\" class=\"toast\" hidden></div>\n\n<section id=\"view-setup\" class=\"auth-wrap\" hidden>\n  <div class=\"auth-card\">\n    <div class=\"auth-top\"><button type=\"button\" class=\"btn btn-sm theme-toggle\" aria-label=\"主题切换\" title=\"主题切换\"></button><button type=\"button\" class=\"btn btn-sm lang-toggle auth-lang\">EN</button></div>\n    <div class=\"brand\">\n      <div class=\"brand-logo\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M17.5 19a4.5 4.5 0 0 0 .9-8.9A6.5 6.5 0 0 0 6 9.5 4.75 4.75 0 0 0 6.5 19h11z\"/></svg></div>\n      <h1>Cloudflare DNS</h1>\n    </div>\n    <p class=\"sub\" data-i18n=\"setupSub\">首次使用，请设置管理密码</p>\n    <form id=\"setup-form\">\n      <div class=\"field\"><label data-i18n=\"setupPwdLabel\">管理密码（至少 6 位）</label><input type=\"password\" id=\"setup-password\" required autocomplete=\"new-password\" placeholder=\"设置管理密码\" data-i18n-ph=\"setupPwdPh\"></div>\n      <div class=\"field\"><label data-i18n=\"confirmPwdLabel\">确认密码</label><input type=\"password\" id=\"setup-password2\" required autocomplete=\"new-password\" placeholder=\"再输入一次\" data-i18n-ph=\"confirmPwdPh\"></div>\n      <div class=\"field\"><label data-i18n=\"setupTokenLabel\">Cloudflare API Token（可稍后设置）</label><input type=\"password\" id=\"setup-token\" autocomplete=\"off\" placeholder=\"可选\" data-i18n-ph=\"setupTokenPh\"></div>\n      <div id=\"setup-error\" class=\"form-error\" hidden></div>\n      <button type=\"submit\" class=\"btn btn-primary\" id=\"setup-btn\" data-i18n=\"setupBtn\">开始使用</button>\n    </form>\n    <p class=\"auth-foot\" data-i18n=\"setupFoot\">Token 权限建议：Zone 读取 + DNS 编辑</p>\n    <p class=\"auth-foot auth-gh\"><a class=\"gh-inline gh-link\" href=\"https://github.com/mydaoke/cfdns-admin\" target=\"_blank\" rel=\"noopener noreferrer\" aria-label=\"我的 GitHub 仓库\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.535-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.245 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12\"/></svg>GitHub 仓库</a></p>\n  </div>\n</section>\n\n<section id=\"view-login\" class=\"auth-wrap\" hidden>\n  <div class=\"auth-card\">\n    <div class=\"auth-top\"><button type=\"button\" class=\"btn btn-sm theme-toggle\" aria-label=\"主题切换\" title=\"主题切换\"></button><button type=\"button\" class=\"btn btn-sm lang-toggle auth-lang\">EN</button></div>\n    <div class=\"brand\">\n      <div class=\"brand-logo\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M17.5 19a4.5 4.5 0 0 0 .9-8.9A6.5 6.5 0 0 0 6 9.5 4.75 4.75 0 0 0 6.5 19h11z\"/></svg></div>\n      <h1>Cloudflare DNS</h1>\n    </div>\n    <p class=\"sub\" data-i18n=\"loginSub\">登录管理后台</p>\n    <form id=\"login-form\">\n      <div class=\"field\"><label data-i18n=\"loginPwdLabel\">管理密码</label><input type=\"password\" id=\"login-password\" required autocomplete=\"current-password\" placeholder=\"输入管理密码\" data-i18n-ph=\"loginPwdPh\"></div>\n      <div id=\"login-error\" class=\"form-error\" hidden></div>\n      <button type=\"submit\" class=\"btn btn-primary\" id=\"login-btn\" data-i18n=\"loginBtn\">登录</button>\n    </form>\n    <p class=\"auth-foot\" data-i18n=\"loginFoot\">Cloudflare DNS 管理</p>\n    <p class=\"auth-foot auth-gh\"><a class=\"gh-inline gh-link\" href=\"https://github.com/mydaoke/cfdns-admin\" target=\"_blank\" rel=\"noopener noreferrer\" aria-label=\"我的 GitHub 仓库\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.535-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.245 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12\"/></svg>GitHub 仓库</a></p>\n  </div>\n</section>\n\n<div id=\"view-dash\" class=\"wrap\" hidden>\n  <div class=\"topbar\">\n    <div class=\"brand\">\n      <div class=\"brand-logo\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M17.5 19a4.5 4.5 0 0 0 .9-8.9A6.5 6.5 0 0 0 6 9.5 4.75 4.75 0 0 0 6.5 19h11z\"/></svg></div>\n      <h1>Cloudflare DNS</h1>\n    </div>\n    <div class=\"top-actions\">\n      <a class=\"btn gh-link\" id=\"gh-link-top\" href=\"https://github.com/mydaoke/cfdns-admin\" target=\"_blank\" rel=\"noopener noreferrer\" title=\"我的 GitHub 仓库\" aria-label=\"我的 GitHub 仓库\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.535-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.245 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12\"/></svg></a>\n      <button type=\"button\" class=\"btn theme-toggle\" id=\"theme-toggle-top\" aria-label=\"主题切换\" title=\"主题切换\"></button>\n      <button class=\"btn\" id=\"lang-toggle-top\" type=\"button\">EN</button>\n      <button class=\"btn\" id=\"btn-settings\" data-i18n=\"settingsBtn\">设置</button>\n      <button class=\"btn\" id=\"btn-logout\" data-i18n=\"logoutBtn\">退出</button>\n    </div>\n  </div>\n  <div id=\"token-banner\" class=\"banner\" hidden>\n    <span data-i18n=\"bannerText\">还没有配置 Cloudflare API Token。</span>\n    <button type=\"button\" class=\"btn btn-sm\" id=\"btn-banner-account\" data-i18n=\"bannerAdd\">添加账号</button>\n  </div>\n  <div class=\"card account-card\">\n    <div class=\"account-row\">\n      <span class=\"lbl\" data-i18n=\"accountLabel\">账号</span>\n      <select id=\"account-select\" aria-label=\"选择 Cloudflare 账号\"></select>\n      <button class=\"btn btn-sm\" id=\"btn-manage-accounts\" data-i18n=\"manageBtn\">管理</button>\n    </div>\n  </div>\n  <div class=\"card zone-card\">\n    <div class=\"zone-row\">\n      <select id=\"zone-select\" aria-label=\"选择域名\"><option value=\"\" data-i18n=\"loading\">加载中…</option></select>\n      <button class=\"btn btn-icon\" id=\"btn-refresh-zones\" title=\"刷新域名列表\" data-i18n-title=\"zoneRefreshTitle\" aria-label=\"刷新域名\">↻</button>\n    </div>\n    <div class=\"zone-tools\">\n      <select id=\"type-filter\" aria-label=\"按类型筛选\">\n        <option value=\"\" data-i18n=\"typeAll\">全部类型</option>\n        <option value=\"A\">A</option><option value=\"AAAA\">AAAA</option>\n        <option value=\"CNAME\">CNAME</option><option value=\"TXT\">TXT</option>\n        <option value=\"MX\">MX</option><option value=\"NS\">NS</option>\n        <option value=\"PTR\">PTR</option><option value=\"SRV\">SRV</option>\n        <option value=\"CAA\">CAA</option>\n      </select>\n      <button class=\"btn btn-primary btn-add\" id=\"btn-add-record\" data-i18n=\"addRecordBtn\">＋ 新增记录</button>\n    </div>\n  </div>\n  <div class=\"list-head\">\n    <span id=\"list-summary\" data-i18n=\"listSummary\">DNS 记录</span>\n    <button class=\"btn btn-sm\" id=\"btn-refresh-records\" data-i18n=\"refreshRecordsBtn\">↻ 刷新</button>\n  </div>\n  <div id=\"records-body\" class=\"record-list\"></div>\n  <div id=\"records-empty\" class=\"empty card\" hidden data-i18n=\"emptySelectZone\">请选择域名</div>\n  <div id=\"records-loading\" class=\"empty card\" hidden><span class=\"spinner\"></span> <span data-i18n=\"loading\">加载中…</span></div>\n  <div class=\"pager\" id=\"pager\" hidden>\n    <span id=\"pager-info\"></span>\n    <div class=\"btns\">\n      <button class=\"btn\" id=\"btn-prev\" data-i18n=\"prevPage\">上一页</button>\n      <button class=\"btn\" id=\"btn-next\" data-i18n=\"nextPage\">下一页</button>\n    </div>\n  </div>\n</div>\n\n<div class=\"modal\" id=\"record-modal\" hidden>\n  <div class=\"modal-card\">\n    <div class=\"modal-head\"><h2 id=\"record-modal-title\">新增记录</h2><button type=\"button\" class=\"icon-x\" data-close=\"record-modal\" aria-label=\"关闭\">×</button></div>\n    <form id=\"record-form\">\n      <div class=\"row2\">\n        <div class=\"field\">\n          <label data-i18n=\"typeLabel\">类型</label>\n          <select id=\"rec-type\">\n            <option value=\"A\">A</option><option value=\"AAAA\">AAAA</option>\n            <option value=\"CNAME\">CNAME</option><option value=\"TXT\">TXT</option>\n            <option value=\"MX\">MX</option><option value=\"NS\">NS</option>\n            <option value=\"PTR\">PTR</option><option value=\"SRV\">SRV</option>\n            <option value=\"CAA\">CAA</option>\n          </select>\n        </div>\n        <div class=\"field\"><label data-i18n=\"ttlLabel\">TTL（1=自动）</label><input type=\"number\" id=\"rec-ttl\" min=\"1\" value=\"1\" inputmode=\"numeric\"></div>\n      </div>\n      <div class=\"field\">\n        <label data-i18n=\"nameLabel\">名称</label>\n        <input type=\"text\" id=\"rec-name\" placeholder=\"@ 或 www 或完整域名\" data-i18n-ph=\"namePh\" required autocapitalize=\"off\" spellcheck=\"false\">\n        <div class=\"hint\" id=\"rec-name-hint\" data-i18n=\"nameHint\">支持 @、子域名或完整域名</div>\n      </div>\n      <div class=\"field\">\n        <label id=\"rec-content-label\" data-i18n=\"contentLabel\">内容</label>\n        <textarea id=\"rec-content\" required autocapitalize=\"off\" spellcheck=\"false\"></textarea>\n        <div class=\"hint\" id=\"rec-content-hint\"></div>\n      </div>\n      <div class=\"field\" id=\"priority-wrap\" hidden>\n        <label data-i18n=\"mxPriorityLabel\">MX 优先级</label>\n        <input type=\"number\" id=\"rec-priority\" min=\"0\" max=\"65535\" inputmode=\"numeric\">\n      </div>\n      <div class=\"field\" id=\"proxy-wrap\">\n        <label class=\"inline-check\"><input type=\"checkbox\" id=\"rec-proxied\"> <span data-i18n=\"proxyCheckbox\">开启 Cloudflare 代理（橙云）</span></label>\n      </div>\n      <div id=\"record-error\" class=\"form-error\" hidden></div>\n      <div class=\"modal-actions\">\n        <button type=\"button\" class=\"btn\" data-close=\"record-modal\" data-i18n=\"cancelBtn\">取消</button>\n        <button type=\"submit\" class=\"btn btn-primary\" id=\"rec-submit\" data-i18n=\"saveBtn\">保存</button>\n      </div>\n    </form>\n  </div>\n</div>\n\n<div class=\"modal\" id=\"settings-modal\" hidden>\n  <div class=\"modal-card\">\n    <div class=\"modal-head\"><h2 data-i18n=\"settingsTitle\">设置</h2><button type=\"button\" class=\"icon-x\" data-close=\"settings-modal\" aria-label=\"关闭\">×</button></div>\n    <div class=\"section-title\" data-i18n=\"accountsSectionTitle\">Cloudflare 账号</div>\n    <p class=\"hint\" style=\"margin:-2px 0 12px\" data-i18n=\"accountsSectionHint\">支持保存多个账号 Token 并随时切换，Token 仅保存在服务器。</p>\n    <button type=\"button\" class=\"btn\" id=\"btn-settings-accounts\" data-i18n=\"manageAccountsBtn\">管理账号</button>\n    <div class=\"section-title\" data-i18n=\"changePwdTitle\">修改管理密码</div>\n    <form id=\"password-form\">\n      <div class=\"field\"><label data-i18n=\"currentPwdLabel\">当前密码</label><input type=\"password\" id=\"pwd-current\" required autocomplete=\"current-password\"></div>\n      <div class=\"row2\">\n        <div class=\"field\"><label data-i18n=\"newPwdLabel\">新密码</label><input type=\"password\" id=\"pwd-new\" required autocomplete=\"new-password\"></div>\n        <div class=\"field\"><label data-i18n=\"confirmNewPwdLabel\">确认新密码</label><input type=\"password\" id=\"pwd-new2\" required autocomplete=\"new-password\"></div>\n      </div>\n      <div id=\"password-error\" class=\"form-error\" hidden></div>\n      <div class=\"modal-actions\">\n        <button type=\"submit\" class=\"btn btn-primary\" id=\"password-save\" data-i18n=\"changePwdBtn\">修改密码</button>\n      </div>\n    </form>\n  </div>\n</div>\n\n<div class=\"modal\" id=\"accounts-modal\" hidden>\n  <div class=\"modal-card\">\n    <div class=\"modal-head\"><h2 data-i18n=\"accountsTitle\">Cloudflare 账号</h2><button type=\"button\" class=\"icon-x\" data-close=\"accounts-modal\" aria-label=\"关闭\">×</button></div>\n    <div id=\"accounts-error\" class=\"form-error\" hidden></div>\n    <div id=\"accounts-list\" class=\"account-list\"></div>\n    <div class=\"section-title\" id=\"account-form-title\">添加账号</div>\n    <form id=\"account-form\">\n      <input type=\"hidden\" id=\"account-id\" value=\"\">\n      <div class=\"field\"><label data-i18n=\"accountNameLabel\">账号名称</label><input type=\"text\" id=\"account-name\" placeholder=\"例如：主账号\" data-i18n-ph=\"accountNamePh\" required maxlength=\"40\" autocomplete=\"off\"></div>\n      <div class=\"field\">\n        <label data-i18n=\"tokenLabel\">API Token</label>\n        <input type=\"password\" id=\"account-token\" placeholder=\"粘贴 Cloudflare API Token\" data-i18n-ph=\"tokenInputPh\" autocomplete=\"off\">\n        <div class=\"hint\" data-i18n=\"tokenHint\">权限建议：Zone → Zone → Read；Zone → DNS → Edit（所有区域）。编辑账号时留空则保持原 Token。</div>\n      </div>\n      <div id=\"account-form-error\" class=\"form-error\" hidden></div>\n      <div class=\"modal-actions\">\n        <button type=\"button\" class=\"btn\" id=\"account-cancel\" hidden data-i18n=\"cancelEdit\">取消编辑</button>\n        <button type=\"submit\" class=\"btn btn-primary\" id=\"account-save\" data-i18n=\"addAccount\">添加账号</button>\n      </div>\n    </form>\n  </div>\n</div>\n\n";
const MAIN_JS = "\n(function () {\n  'use strict';\n  const CF = window.CFDNS || { view: 'login', csrf: '', tokenSet: false };\n  const $ = function (id) { return document.getElementById(id); };\n  const API_URL = new URL('./', location.href).pathname;\n\n  const I18N = {\n    zh: {\n      docTitle: 'Cloudflare DNS 管理',\n      setupSub: '首次使用，请设置管理密码',\n      setupPwdLabel: '管理密码（至少 6 位）',\n      setupPwdPh: '设置管理密码',\n      confirmPwdLabel: '确认密码',\n      confirmPwdPh: '再输入一次',\n      setupTokenLabel: 'Cloudflare API Token（可稍后设置）',\n      setupTokenPh: '可选',\n      setupBtn: '开始使用',\n      setupFoot: 'Token 权限建议：Zone 读取 + DNS 编辑',\n      loginSub: '登录管理后台',\n      loginPwdLabel: '管理密码',\n      loginPwdPh: '输入管理密码',\n      loginBtn: '登录',\n      loginFoot: 'Cloudflare DNS 管理后台',\n      pwdTooShort: '管理密码至少 6 位',\n      pwdMismatch: '两次输入的密码不一致',\n      enterPwd: '请输入密码',\n      settingsBtn: '设置',\n      logoutBtn: '退出',\n      bannerText: '还没有配置 Cloudflare API Token。',\n      bannerAdd: '添加账号',\n      accountLabel: '账号',\n      manageBtn: '管理',\n      noAccountsOption: '未配置账号',\n      loading: '加载中…',\n      zoneRefreshTitle: '刷新域名列表',\n      typeAll: '全部类型',\n      addRecordBtn: '＋ 新增记录',\n      listSummary: 'DNS 记录',\n      refreshRecordsBtn: '↻ 刷新',\n      prevPage: '上一页',\n      nextPage: '下一页',\n      zoneNoZones: '没有可管理的域名',\n      zoneLoadFail: '加载失败',\n      noRecords: '这个域名下还没有记录',\n      emptySelectZone: '请选择域名',\n      noAccountRecords: '请先添加 Cloudflare 账号',\n      listSummaryCount: 'DNS 记录 · 共 {n} 条',\n      pagerInfo: '第 {page} / {pages} 页 · 共 {total} 条',\n      proxyOn: '已代理',\n      proxyOff: '仅 DNS',\n      noProxy: '无代理',\n      ttlAuto: '自动',\n      editBtn: '编辑',\n      deleteBtn: '删除',\n      addRecordTitle: '新增记录',\n      editRecordTitle: '编辑记录',\n      typeLabel: '类型',\n      ttlLabel: 'TTL（1=自动）',\n      nameLabel: '名称',\n      namePh: '@ 或 www 或完整域名',\n      nameHint: '支持 @、子域名或完整域名',\n      nameHintSrv: 'SRV 名称需形如 _service._proto.主机，例如 _http._tcp.example.com',\n      contentLabel: '内容',\n      mxPriorityLabel: 'MX 优先级',\n      proxyCheckbox: '开启 Cloudflare 代理（橙云）',\n      cancelBtn: '取消',\n      saveBtn: '保存',\n      confirmDeleteRecord: '确定删除 {type} 记录 {name} 吗？',\n      deleted: '已删除',\n      proxySwitchedOff: '已切换为仅 DNS',\n      proxySwitchedOn: '已开启代理',\n      recordUpdated: '记录已更新',\n      recordAdded: '记录已添加',\n      selectZoneFirst: '请先选择域名',\n      settingsTitle: '设置',\n      accountsSectionTitle: 'Cloudflare 账号',\n      accountsSectionHint: '支持保存多个账号 Token 并随时切换，Token 仅保存在服务器。',\n      manageAccountsBtn: '管理账号',\n      changePwdTitle: '修改管理密码',\n      currentPwdLabel: '当前密码',\n      newPwdLabel: '新密码',\n      confirmNewPwdLabel: '确认新密码',\n      changePwdBtn: '修改密码',\n      newPwdTooShort: '新密码至少 6 位',\n      newPwdMismatch: '两次输入的新密码不一致',\n      pwdChanged: '密码已修改',\n      accountsTitle: 'Cloudflare 账号',\n      accountsEmpty: '还没有账号，请在下方添加',\n      activeBadge: '当前',\n      activateBtn: '切换',\n      addAccount: '添加账号',\n      editAccount: '编辑账号',\n      accountNameLabel: '账号名称',\n      accountNamePh: '例如：主账号',\n      tokenLabel: 'API Token',\n      tokenInputPh: '粘贴 Cloudflare API Token',\n      tokenInputPhEdit: '留空则保持原 Token',\n      tokenHint: '权限建议：Zone → Zone → Read；Zone → DNS → Edit（所有区域）。编辑账号时留空则保持原 Token。',\n      cancelEdit: '取消编辑',\n      saveAccount: '保存修改',\n      accountAdded: '账号已添加',\n      accountUpdated: '账号已更新',\n      accountDeleted: '账号已删除',\n      confirmDeleteAccount: '确定删除账号「{name}」吗？',\n      switchedTo: '已切换到「{name}」',\n      switchedAccount: '已切换账号',\n      fillAccountName: '请填写账号名称',\n      fillToken: '请填写 API Token',\n      langTitle: '切换语言',\n      themeAuto: '跟随系统',\n      themeLight: '浅色',\n      themeDark: '深色',\n      themeLabel: '主题：{mode}（点击切换）',\n      themeToast: '主题：{mode}',\n      mxPriorityRequired: 'MX 记录需要填写优先级',\n      proxyToggleTitle: '点击切换代理状态',\n      apiBadResponse: '服务器返回格式异常（HTTP {status}）',\n      apiRequestFailed: '请求失败（HTTP {status}）',\n      noZonesPermission: '账号下没有可用域名，请检查 Token 权限'\n    },\n    en: {\n      docTitle: 'Cloudflare DNS Manager',\n      setupSub: 'First-time setup — create an admin password',\n      setupPwdLabel: 'Admin password (min 6 characters)',\n      setupPwdPh: 'Set an admin password',\n      confirmPwdLabel: 'Confirm password',\n      confirmPwdPh: 'Enter it again',\n      setupTokenLabel: 'Cloudflare API Token (optional, can be set later)',\n      setupTokenPh: 'Optional',\n      setupBtn: 'Get started',\n      setupFoot: 'Suggested token permissions: Zone Read + DNS Edit',\n      loginSub: 'Sign in to the admin panel',\n      loginPwdLabel: 'Admin password',\n      loginPwdPh: 'Enter admin password',\n      loginBtn: 'Sign in',\n      loginFoot: 'Cloudflare DNS Manager',\n      pwdTooShort: 'Admin password must be at least 6 characters',\n      pwdMismatch: 'Passwords do not match',\n      enterPwd: 'Please enter your password',\n      settingsBtn: 'Settings',\n      logoutBtn: 'Log out',\n      bannerText: 'No Cloudflare API Token configured yet.',\n      bannerAdd: 'Add account',\n      accountLabel: 'Account',\n      manageBtn: 'Manage',\n      noAccountsOption: 'No account',\n      loading: 'Loading…',\n      zoneRefreshTitle: 'Refresh zone list',\n      typeAll: 'All types',\n      addRecordBtn: '＋ New record',\n      listSummary: 'DNS records',\n      refreshRecordsBtn: '↻ Refresh',\n      prevPage: 'Previous',\n      nextPage: 'Next',\n      zoneNoZones: 'No zones available',\n      zoneLoadFail: 'Failed to load',\n      noRecords: 'No records in this zone yet',\n      emptySelectZone: 'Select a zone',\n      noAccountRecords: 'Add a Cloudflare account first',\n      listSummaryCount: 'DNS records · {n} total',\n      pagerInfo: 'Page {page} / {pages} · {total} total',\n      proxyOn: 'Proxied',\n      proxyOff: 'DNS only',\n      noProxy: 'No proxy',\n      ttlAuto: 'Auto',\n      editBtn: 'Edit',\n      deleteBtn: 'Delete',\n      addRecordTitle: 'New record',\n      editRecordTitle: 'Edit record',\n      typeLabel: 'Type',\n      ttlLabel: 'TTL (1 = Auto)',\n      nameLabel: 'Name',\n      namePh: '@, www, or full domain',\n      nameHint: 'Use @, a subdomain, or a full domain name',\n      nameHintSrv: 'SRV name must look like _service._proto.host, e.g. _http._tcp.example.com',\n      contentLabel: 'Content',\n      mxPriorityLabel: 'MX priority',\n      proxyCheckbox: 'Enable Cloudflare proxy (orange cloud)',\n      cancelBtn: 'Cancel',\n      saveBtn: 'Save',\n      confirmDeleteRecord: 'Delete {type} record {name}?',\n      deleted: 'Deleted',\n      proxySwitchedOff: 'Switched to DNS only',\n      proxySwitchedOn: 'Proxy enabled',\n      recordUpdated: 'Record updated',\n      recordAdded: 'Record added',\n      selectZoneFirst: 'Select a zone first',\n      settingsTitle: 'Settings',\n      accountsSectionTitle: 'Cloudflare accounts',\n      accountsSectionHint: 'Save multiple account tokens and switch anytime. Tokens stay on the server.',\n      manageAccountsBtn: 'Manage accounts',\n      changePwdTitle: 'Change admin password',\n      currentPwdLabel: 'Current password',\n      newPwdLabel: 'New password',\n      confirmNewPwdLabel: 'Confirm new password',\n      changePwdBtn: 'Change password',\n      newPwdTooShort: 'New password must be at least 6 characters',\n      newPwdMismatch: 'New passwords do not match',\n      pwdChanged: 'Password changed',\n      accountsTitle: 'Cloudflare accounts',\n      accountsEmpty: 'No accounts yet. Add one below.',\n      activeBadge: 'Active',\n      activateBtn: 'Switch',\n      addAccount: 'Add account',\n      editAccount: 'Edit account',\n      accountNameLabel: 'Account name',\n      accountNamePh: 'e.g. Main account',\n      tokenLabel: 'API Token',\n      tokenInputPh: 'Paste Cloudflare API Token',\n      tokenInputPhEdit: 'Leave blank to keep current token',\n      tokenHint: 'Suggested: Zone → Zone → Read; Zone → DNS → Edit (all zones). Leave blank when editing to keep the current token.',\n      cancelEdit: 'Cancel edit',\n      saveAccount: 'Save changes',\n      accountAdded: 'Account added',\n      accountUpdated: 'Account updated',\n      accountDeleted: 'Account deleted',\n      confirmDeleteAccount: 'Delete account \"{name}\"?',\n      switchedTo: 'Switched to \"{name}\"',\n      switchedAccount: 'Account switched',\n      fillAccountName: 'Please enter an account name',\n      fillToken: 'Please enter an API Token',\n      langTitle: 'Switch language',\n      themeAuto: 'Follow system',\n      themeLight: 'Light',\n      themeDark: 'Dark',\n      themeLabel: 'Theme: {mode} (click to switch)',\n      themeToast: 'Theme: {mode}',\n      mxPriorityRequired: 'MX records require a priority',\n      proxyToggleTitle: 'Click to toggle proxy status',\n      apiBadResponse: 'Unexpected server response (HTTP {status})',\n      apiRequestFailed: 'Request failed (HTTP {status})',\n      noZonesPermission: 'No zones in this account. Check token permissions.'\n    }\n  };\n\n  let lang = 'zh';\n\n  function T(key, vars) {\n    let s = (I18N[lang] && I18N[lang][key]) || (I18N.zh[key] || key);\n    if (vars) {\n      Object.keys(vars).forEach(function (k) {\n        s = s.replace(new RegExp('\\\\{' + k + '\\\\}', 'g'), String(vars[k]));\n      });\n    }\n    return s;\n  }\n\n  function setLang(next) {\n    lang = (next === 'en') ? 'en' : 'zh';\n    try { localStorage.setItem('cfdns_lang', lang); } catch (e) {}\n    document.cookie = 'cfdns_lang=' + lang + '; path=/; max-age=31536000; SameSite=Lax';\n    applyLang();\n  }\n\n\n  function esc(v) {\n    return String(v === null || v === undefined ? '' : v).replace(/[&<>\"']/g, function (c) {\n      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' }[c];\n    });\n  }\n\n  let toastTimer = null;\n  function toast(msg, kind) {\n    const el = $('toast');\n    el.textContent = msg;\n    el.className = 'toast ' + (kind || 'ok');\n    el.hidden = false;\n    if (toastTimer) clearTimeout(toastTimer);\n    toastTimer = setTimeout(function () { el.hidden = true; }, 3600);\n  }\n\n  function showError(el, msg) {\n    el.textContent = msg;\n    el.hidden = false;\n  }\n  function hideError(el) {\n    el.textContent = '';\n    el.hidden = true;\n  }\n\n  async function api(action, data) {\n    const payload = Object.assign({ action: action, lang: lang }, data || {});\n    const res = await fetch(API_URL, {\n      method: 'POST',\n      credentials: 'same-origin',\n      headers: {\n        'Content-Type': 'application/json',\n        'Accept': 'application/json',\n        'X-CSRF-Token': CF.csrf\n      },\n      body: JSON.stringify(payload)\n    });\n    let j = null;\n    try { j = await res.json(); } catch (e) {\n      throw new Error(T('apiBadResponse', { status: res.status }));\n    }\n    if (!res.ok || !j || !j.ok) {\n      throw new Error((j && j.error) ? j.error : T('apiRequestFailed', { status: res.status }));\n    }\n    return j;\n  }\n\n  const state = {\n    zones: [],\n    zone: '',\n    zoneName: '',\n    records: [],\n    page: 1,\n    perPage: 100,\n    totalPages: 1,\n    totalCount: 0,\n    typeFilter: '',\n    editing: null,\n    accounts: [],\n    activeAccount: '',\n    loadingZones: false,\n    loadingRecords: false,\n    recordsError: ''\n  };\n\n  function setView(view) {\n    ['setup', 'login', 'dash'].forEach(function (v) {\n      const el = $('view-' + v);\n      if (el) el.hidden = (v !== view);\n    });\n  }\n\n  /* ---------- 登录 / 初始化 ---------- */\n\n  $('setup-form').addEventListener('submit', async function (e) {\n    e.preventDefault();\n    const err = $('setup-error');\n    hideError(err);\n    const p1 = $('setup-password').value;\n    const p2 = $('setup-password2').value;\n    const token = $('setup-token').value.trim();\n    if (p1.length < 6) { showError(err, T('pwdTooShort')); return; }\n    if (p1 !== p2) { showError(err, T('pwdMismatch')); return; }\n    const btn = $('setup-btn');\n    btn.disabled = true;\n    try {\n      await api('setup', { password: p1, token: token });\n      location.reload();\n    } catch (ex) {\n      showError(err, ex.message);\n      btn.disabled = false;\n    }\n  });\n\n  $('login-form').addEventListener('submit', async function (e) {\n    e.preventDefault();\n    const err = $('login-error');\n    hideError(err);\n    const password = $('login-password').value;\n    if (!password) { showError(err, T('enterPwd')); return; }\n    const btn = $('login-btn');\n    btn.disabled = true;\n    try {\n      await api('login', { password: password });\n      location.reload();\n    } catch (ex) {\n      showError(err, ex.message);\n      btn.disabled = false;\n    }\n  });\n\n  $('btn-logout').addEventListener('click', async function () {\n    try { await api('logout'); } catch (e) { /* ignore */ }\n    location.reload();\n  });\n\n  /* ---------- 域名 / 记录 ---------- */\n\n  async function loadZones(keepSelection) {\n    if (state.loadingZones) return;\n    state.loadingZones = true;\n    const sel = $('zone-select');\n    sel.disabled = true;\n    const prev = keepSelection ? state.zone : '';\n    try {\n      const r = await api('zones');\n      state.zones = r.zones || [];\n      if (!state.zones.length) {\n        sel.innerHTML = '<option value=\"\">' + esc(T('zoneNoZones')) + '</option>';\n        state.zone = '';\n        state.records = [];\n        state.recordsError = T('noZonesPermission');\n        renderRecords();\n        return;\n      }\n      sel.innerHTML = state.zones.map(function (z) {\n        return '<option value=\"' + esc(z.id) + '\">' + esc(z.name) + (z.status && z.status !== 'active' ? ' [' + esc(z.status) + ']' : '') + '</option>';\n      }).join('');\n      let saved = '';\n      try { saved = localStorage.getItem('cfdns_zone') || ''; } catch (e) { saved = ''; }\n      let pick = prev || saved;\n      if (!pick || !state.zones.some(function (z) { return z.id === pick; })) {\n        pick = state.zones[0].id;\n      }\n      state.zone = pick;\n      sel.value = pick;\n      try { localStorage.setItem('cfdns_zone', pick); } catch (e) {}\n      state.recordsError = '';\n      await loadRecords(1);\n    } catch (ex) {\n      sel.innerHTML = '<option value=\"\">' + esc(T('zoneLoadFail')) + '</option>';\n      state.zones = [];\n      state.zone = '';\n      state.records = [];\n      state.recordsError = ex.message;\n      renderRecords();\n    } finally {\n      state.loadingZones = false;\n      sel.disabled = false;\n    }\n  }\n\n  async function loadRecords(page) {\n    if (!state.zone) {\n      state.records = [];\n      state.recordsError = T('emptySelectZone');\n      renderRecords();\n      return;\n    }\n    if (state.loadingRecords) return;\n    state.loadingRecords = true;\n    state.page = page || 1;\n    state.recordsError = '';\n    $('records-loading').hidden = false;\n    $('records-empty').hidden = true;\n    $('records-body').innerHTML = '';\n    $('pager').hidden = true;\n    try {\n      const r = await api('records', {\n        zone: state.zone,\n        page: state.page,\n        per_page: state.perPage,\n        type: state.typeFilter\n      });\n      state.records = r.records || [];\n      const info = r.info || {};\n      state.totalPages = parseInt(info.total_pages || '1', 10) || 1;\n      state.totalCount = parseInt(info.total_count || String(state.records.length), 10) || 0;\n      if (info.page) state.page = parseInt(info.page, 10) || state.page;\n      state.zoneName = r.zone || state.zoneName;\n    } catch (ex) {\n      state.records = [];\n      state.recordsError = ex.message;\n    } finally {\n      state.loadingRecords = false;\n      $('records-loading').hidden = true;\n      renderRecords();\n    }\n  }\n\n  function renderRecords() {\n    const body = $('records-body');\n    const empty = $('records-empty');\n    const pager = $('pager');\n    const summary = $('list-summary');\n\n    if (state.recordsError) {\n      body.innerHTML = '';\n      empty.textContent = state.recordsError;\n      empty.hidden = false;\n      pager.hidden = true;\n      summary.textContent = T('listSummary');\n      return;\n    }\n    if (!state.records.length) {\n      body.innerHTML = '';\n      empty.textContent = state.zone ? T('noRecords') : T('emptySelectZone');\n      empty.hidden = false;\n      pager.hidden = true;\n      summary.textContent = T('listSummary');\n      return;\n    }\n\n    empty.hidden = true;\n    const proxyTypes = ['A', 'AAAA', 'CNAME'];\n    body.innerHTML = state.records.map(function (r) {\n      const canProxy = proxyTypes.indexOf(r.type) !== -1;\n      const proxyHtml = canProxy\n        ? '<button class=\"pill ' + (r.proxied ? 'on' : 'off') + '\" data-act=\"proxy\" data-id=\"' + esc(r.id) + '\" title=\"' + esc(T('proxyToggleTitle')) + '\">' + (r.proxied ? T('proxyOn') : T('proxyOff')) + '</button>'\n        : '<span class=\"meta-chip\">' + esc(T('noProxy')) + '</span>';\n      const ttl = r.ttl === 1 ? T('ttlAuto') : (r.ttl + 's');\n      return '<article class=\"rec-card\">' +\n        '<div class=\"rec-top\">' +\n          '<span class=\"type-badge\">' + esc(r.type) + '</span>' +\n          '<span class=\"rec-name mono\">' + esc(r.name) + '</span>' +\n        '</div>' +\n        '<div class=\"rec-content mono\">' + esc(r.content) + '</div>' +\n        '<div class=\"rec-meta\">' + proxyHtml +\n          '<span class=\"meta-chip\">TTL ' + esc(ttl) + '</span>' +\n        '</div>' +\n        '<div class=\"rec-actions\">' +\n          '<button class=\"btn\" data-act=\"edit\" data-id=\"' + esc(r.id) + '\">' + esc(T('editBtn')) + '</button>' +\n          '<button class=\"btn btn-danger\" data-act=\"del\" data-id=\"' + esc(r.id) + '\">' + esc(T('deleteBtn')) + '</button>' +\n        '</div>' +\n      '</article>';\n    }).join('');\n\n    summary.textContent = T('listSummaryCount', { n: state.totalCount });\n    pager.hidden = false;\n    $('pager-info').textContent = T('pagerInfo', { page: state.page, pages: state.totalPages, total: state.totalCount });\n    $('btn-prev').disabled = state.page <= 1;\n    $('btn-next').disabled = state.page >= state.totalPages;\n  }\n\n  $('records-body').addEventListener('click', function (e) {\n    const btn = e.target.closest('[data-act]');\n    if (!btn) return;\n    const rec = state.records.find(function (x) { return x.id === btn.dataset.id; });\n    if (!rec) return;\n    const act = btn.dataset.act;\n    if (act === 'edit') openRecordModal(rec);\n    else if (act === 'del') deleteRecord(rec);\n    else if (act === 'proxy') toggleProxy(rec, btn);\n  });\n\n  async function deleteRecord(rec) {\n    if (!confirm(T('confirmDeleteRecord', { type: rec.type, name: rec.name }))) return;\n    try {\n      await api('delete_record', { zone: state.zone, id: rec.id });\n      toast(T('deleted'));\n      loadRecords(state.page);\n    } catch (ex) {\n      toast(ex.message, 'bad');\n    }\n  }\n\n  async function toggleProxy(rec, btn) {\n    btn.disabled = true;\n    try {\n      await api('save_record', {\n        zone: state.zone,\n        id: rec.id,\n        type: rec.type,\n        name: rec.name,\n        content: rec.content,\n        ttl: rec.ttl,\n        priority: rec.priority,\n        proxied: !rec.proxied\n      });\n      toast(rec.proxied ? T('proxySwitchedOff') : T('proxySwitchedOn'));\n      loadRecords(state.page);\n    } catch (ex) {\n      toast(ex.message, 'bad');\n      btn.disabled = false;\n    }\n  }\n\n  $('zone-select').addEventListener('change', function () {\n    state.zone = this.value;\n    state.records = [];\n    state.recordsError = '';\n    try { localStorage.setItem('cfdns_zone', state.zone); } catch (e) {}\n    loadRecords(1);\n  });\n  $('type-filter').addEventListener('change', function () {\n    state.typeFilter = this.value;\n    loadRecords(1);\n  });\n  $('btn-refresh-zones').addEventListener('click', function () { loadZones(true); });\n  $('btn-refresh-records').addEventListener('click', function () { loadRecords(state.page); });\n  $('btn-prev').addEventListener('click', function () { if (state.page > 1) loadRecords(state.page - 1); });\n  $('btn-next').addEventListener('click', function () { if (state.page < state.totalPages) loadRecords(state.page + 1); });\n\n  /* ---------- 记录弹窗 ---------- */\n\n  const TYPE_HINTS = {\n    A: { labelZh: '内容 / IPv4 地址', labelEn: 'Content / IPv4 address', hintZh: '例如 1.2.3.4', hintEn: 'e.g. 1.2.3.4', ph: '1.2.3.4' },\n    AAAA: { labelZh: '内容 / IPv6 地址', labelEn: 'Content / IPv6 address', hintZh: '例如 2001:db8::1', hintEn: 'e.g. 2001:db8::1', ph: '2001:db8::1' },\n    CNAME: { labelZh: '内容 / 目标域名', labelEn: 'Content / target host', hintZh: '例如 example.com', hintEn: 'e.g. example.com', ph: 'example.com' },\n    TXT: { labelZh: '内容 / 文本', labelEn: 'Content / text', hintZh: 'TXT 记录文本内容', hintEn: 'TXT record text', ph: 'v=spf1 include:example.com ~all' },\n    MX: { labelZh: '内容 / 邮件服务器', labelEn: 'Content / mail server', hintZh: '例如 mail.example.com，并在下方填写优先级', hintEn: 'e.g. mail.example.com — set priority below', ph: 'mail.example.com' },\n    NS: { labelZh: '内容 / 名称服务器', labelEn: 'Content / nameserver', hintZh: '例如 ns1.example.com', hintEn: 'e.g. ns1.example.com', ph: 'ns1.example.com' },\n    PTR: { labelZh: '内容 / 反向解析目标', labelEn: 'Content / PTR target', hintZh: '例如 host.example.com', hintEn: 'e.g. host.example.com', ph: 'host.example.com' },\n    SRV: { labelZh: '内容 / 优先级 权重 端口 目标', labelEn: 'Content / priority weight port target', hintZh: '格式：优先级 权重 端口 目标，例如 10 5 8080 example.com；名称需形如 _http._tcp.example.com', hintEn: 'Format: priority weight port target, e.g. 10 5 8080 example.com; name must look like _http._tcp.example.com', ph: '10 5 8080 example.com' },\n    CAA: { labelZh: '内容 / flags tag value', labelEn: 'Content / flags tag value', hintZh: '格式：flags tag value，例如 0 issue letsencrypt.org', hintEn: 'Format: flags tag value, e.g. 0 issue letsencrypt.org', ph: '0 issue letsencrypt.org' }\n  };\n\n  function updateRecordFields() {\n    const type = $('rec-type').value;\n    const h = TYPE_HINTS[type] || TYPE_HINTS.A;\n    $('rec-content-label').textContent = (lang === 'en') ? h.labelEn : h.labelZh;\n    $('rec-content-hint').textContent = (lang === 'en') ? h.hintEn : h.hintZh;\n    $('rec-content').placeholder = h.ph;\n    $('priority-wrap').hidden = (type !== 'MX');\n    $('proxy-wrap').style.display = (['A', 'AAAA', 'CNAME'].indexOf(type) !== -1) ? '' : 'none';\n    $('rec-name-hint').textContent = (type === 'SRV') ? T('nameHintSrv') : T('nameHint');\n  }\n\n  function openRecordModal(rec) {\n    state.editing = rec || null;\n    $('record-modal-title').textContent = rec ? T('editRecordTitle') : T('addRecordTitle');\n    $('record-form').reset();\n    hideError($('record-error'));\n    $('rec-type').value = rec ? rec.type : 'A';\n    $('rec-name').value = rec ? rec.name : '';\n    $('rec-content').value = rec ? rec.content : '';\n    $('rec-ttl').value = rec ? rec.ttl : 1;\n    $('rec-priority').value = (rec && rec.priority !== null && rec.priority !== undefined) ? rec.priority : '';\n    $('rec-proxied').checked = rec ? !!rec.proxied : false;\n    updateRecordFields();\n    $('record-modal').hidden = false;\n    setTimeout(function () { $('rec-name').focus(); }, 40);\n  }\n\n  function closeModal(id) {\n    const el = $(id);\n    if (el) el.hidden = true;\n  }\n\n  $('rec-type').addEventListener('change', updateRecordFields);\n\n  $('record-form').addEventListener('submit', async function (e) {\n    e.preventDefault();\n    const err = $('record-error');\n    hideError(err);\n    const type = $('rec-type').value;\n    const payload = {\n      zone: state.zone,\n      type: type,\n      name: $('rec-name').value.trim(),\n      content: $('rec-content').value.trim(),\n      ttl: parseInt($('rec-ttl').value || '1', 10) || 1\n    };\n    if (type === 'MX') {\n      const pv = $('rec-priority').value;\n      if (pv === '') { showError(err, T('mxPriorityRequired')); return; }\n      payload.priority = parseInt(pv, 10);\n    }\n    if (['A', 'AAAA', 'CNAME'].indexOf(type) !== -1) {\n      payload.proxied = $('rec-proxied').checked;\n    }\n    if (state.editing) payload.id = state.editing.id;\n    const btn = $('rec-submit');\n    btn.disabled = true;\n    try {\n      await api('save_record', payload);\n      closeModal('record-modal');\n      toast(state.editing ? T('recordUpdated') : T('recordAdded'));\n      loadRecords(state.editing ? state.page : 1);\n    } catch (ex) {\n      showError(err, ex.message);\n      btn.disabled = false;\n    }\n  });\n\n  $('btn-add-record').addEventListener('click', function () {\n    if (!state.zone) { toast(T('selectZoneFirst'), 'bad'); return; }\n    openRecordModal(null);\n  });\n\n  /* ---------- 设置 / 账号管理 ---------- */\n\n  function openSettings() {\n    hideError($('password-error'));\n    $('settings-modal').hidden = false;\n  }\n\n  $('btn-settings').addEventListener('click', openSettings);\n\n  $('btn-settings-accounts').addEventListener('click', function () {\n    closeModal('settings-modal');\n    openAccounts();\n  });\n\n  function renderAccountSelect() {\n    const sel = $('account-select');\n    if (!state.accounts.length) {\n      sel.innerHTML = '<option value=\"\">' + esc(T('noAccountsOption')) + '</option>';\n      sel.disabled = true;\n      return;\n    }\n    sel.innerHTML = state.accounts.map(function (a) {\n      return '<option value=\"' + esc(a.id) + '\">' + esc(a.name) + '</option>';\n    }).join('');\n    sel.value = state.activeAccount;\n    sel.disabled = false;\n  }\n\n  function renderAccounts() {\n    const list = $('accounts-list');\n    if (!state.accounts.length) {\n      list.innerHTML = '<div class=\"account-empty\">' + esc(T('accountsEmpty')) + '</div>';\n      return;\n    }\n    list.innerHTML = state.accounts.map(function (a) {\n      const active = a.id === state.activeAccount;\n      return '<div class=\"account-item\">' +\n        '<div class=\"account-info\">' +\n          '<div class=\"account-name\">' + esc(a.name) + (active ? ' <span class=\"active-badge\">' + esc(T('activeBadge')) + '</span>' : '') + '</div>' +\n          '<div class=\"account-token mono\">Token ' + esc(a.token_masked) + '</div>' +\n        '</div>' +\n        '<div class=\"account-item-actions\">' +\n          (active ? '' : '<button type=\"button\" class=\"btn btn-sm\" data-account-act=\"activate\" data-id=\"' + esc(a.id) + '\">' + esc(T('activateBtn')) + '</button>') +\n          '<button type=\"button\" class=\"btn btn-sm\" data-account-act=\"edit\" data-id=\"' + esc(a.id) + '\">' + esc(T('editBtn')) + '</button>' +\n          '<button type=\"button\" class=\"btn btn-sm btn-danger\" data-account-act=\"delete\" data-id=\"' + esc(a.id) + '\">' + esc(T('deleteBtn')) + '</button>' +\n        '</div>' +\n      '</div>';\n    }).join('');\n  }\n\n  function resetAccountForm() {\n    $('account-id').value = '';\n    $('account-name').value = '';\n    $('account-token').value = '';\n    $('account-form-title').textContent = T('addAccount');\n    $('account-token').placeholder = T('tokenInputPh');\n    $('account-cancel').hidden = true;\n    $('account-save').textContent = T('addAccount');\n    hideError($('account-form-error'));\n  }\n\n  async function refreshAccounts(reloadZones) {\n    try {\n      const r = await api('accounts');\n      state.accounts = r.accounts || [];\n      state.activeAccount = r.active || '';\n      renderAccountSelect();\n      renderAccounts();\n      $('token-banner').hidden = state.accounts.length > 0;\n      if (!state.accounts.length) {\n        state.zone = '';\n        state.zones = [];\n        state.records = [];\n        state.recordsError = T('noAccountRecords');\n        $('zone-select').innerHTML = '<option value=\"\">' + esc(T('noAccountsOption')) + '</option>';\n        renderRecords();\n      } else if (reloadZones) {\n        await loadZones(false);\n      }\n    } catch (ex) {\n      toast(ex.message, 'bad');\n    }\n  }\n\n  function openAccounts() {\n    hideError($('accounts-error'));\n    resetAccountForm();\n    renderAccounts();\n    $('accounts-modal').hidden = false;\n  }\n\n  $('btn-manage-accounts').addEventListener('click', openAccounts);\n  $('btn-banner-account').addEventListener('click', openAccounts);\n  $('account-cancel').addEventListener('click', resetAccountForm);\n\n  $('account-form').addEventListener('submit', async function (e) {\n    e.preventDefault();\n    const err = $('account-form-error');\n    hideError(err);\n    const id = $('account-id').value;\n    const name = $('account-name').value.trim();\n    const token = $('account-token').value.trim();\n    if (!name) { showError(err, T('fillAccountName')); return; }\n    if (!id && !token) { showError(err, T('fillToken')); return; }\n    const btn = $('account-save');\n    btn.disabled = true;\n    try {\n      if (id) {\n        const payload = { id: id, name: name };\n        if (token) payload.token = token;\n        await api('account_update', payload);\n        toast(T('accountUpdated'));\n      } else {\n        await api('account_add', { name: name, token: token });\n        toast(T('accountAdded'));\n      }\n      resetAccountForm();\n      await refreshAccounts(true);\n      renderAccounts();\n      btn.disabled = false;\n    } catch (ex) {\n      showError(err, ex.message);\n      btn.disabled = false;\n    }\n  });\n\n  $('accounts-list').addEventListener('click', async function (e) {\n    const btn = e.target.closest('[data-account-act]');\n    if (!btn) return;\n    const act = btn.getAttribute('data-account-act');\n    const id = btn.getAttribute('data-id');\n    const acc = state.accounts.find(function (a) { return a.id === id; });\n    if (!acc) return;\n    if (act === 'edit') {\n      $('account-id').value = acc.id;\n      $('account-name').value = acc.name;\n      $('account-token').value = '';\n      $('account-token').placeholder = T('tokenInputPhEdit');\n      $('account-form-title').textContent = T('editAccount');\n      $('account-cancel').hidden = false;\n      $('account-save').textContent = T('saveAccount');\n      hideError($('account-form-error'));\n      $('account-name').focus();\n      return;\n    }\n    if (act === 'activate') {\n      btn.disabled = true;\n      try {\n        await api('account_set_active', { id: id });\n        toast(T('switchedTo', { name: acc.name }));\n        await refreshAccounts(true);\n      } catch (ex) {\n        toast(ex.message, 'bad');\n        btn.disabled = false;\n      }\n      return;\n    }\n    if (act === 'delete') {\n      if (!confirm(T('confirmDeleteAccount', { name: acc.name }))) return;\n      btn.disabled = true;\n      try {\n        await api('account_delete', { id: id });\n        toast(T('accountDeleted'));\n        if ($('account-id').value === id) resetAccountForm();\n        await refreshAccounts(true);\n      } catch (ex) {\n        toast(ex.message, 'bad');\n        btn.disabled = false;\n      }\n    }\n  });\n\n  $('account-select').addEventListener('change', async function () {\n    const id = this.value;\n    if (!id || id === state.activeAccount) return;\n    this.disabled = true;\n    try {\n      await api('account_set_active', { id: id });\n      state.activeAccount = id;\n      toast(T('switchedAccount'));\n      await refreshAccounts(true);\n    } catch (ex) {\n      toast(ex.message, 'bad');\n      renderAccountSelect();\n    } finally {\n      $('account-select').disabled = false;\n    }\n  });\n\n  $('password-form').addEventListener('submit', async function (e) {\n    e.preventDefault();\n    const err = $('password-error');\n    hideError(err);\n    const current = $('pwd-current').value;\n    const n1 = $('pwd-new').value;\n    const n2 = $('pwd-new2').value;\n    if (n1.length < 6) { showError(err, T('newPwdTooShort')); return; }\n    if (n1 !== n2) { showError(err, T('newPwdMismatch')); return; }\n    const btn = $('password-save');\n    btn.disabled = true;\n    try {\n      await api('change_password', { current: current, new_password: n1 });\n      $('pwd-current').value = '';\n      $('pwd-new').value = '';\n      $('pwd-new2').value = '';\n      toast(T('pwdChanged'));\n      btn.disabled = false;\n    } catch (ex) {\n      showError(err, ex.message);\n      btn.disabled = false;\n    }\n  });\n\n  /* ---------- 弹窗关闭 ---------- */\n\n  document.querySelectorAll('[data-close]').forEach(function (btn) {\n    btn.addEventListener('click', function () {\n      closeModal(btn.getAttribute('data-close'));\n    });\n  });\n  document.querySelectorAll('.modal').forEach(function (m) {\n    m.addEventListener('click', function (e) {\n      if (e.target === m) m.hidden = true;\n    });\n  });\n  document.addEventListener('keydown', function (e) {\n    if (e.key === 'Escape') {\n      closeModal('record-modal');\n      closeModal('settings-modal');\n      closeModal('accounts-modal');\n    }\n  });\n\n  /* ---------- 多语言应用 ---------- */\n\n  function themeModeName(mode) {\n    return mode === 'light' ? T('themeLight') : (mode === 'dark' ? T('themeDark') : T('themeAuto'));\n  }\n  function updateThemeButtons() {\n    if (!window.__cfdnsTheme) return;\n    var mode = window.__cfdnsTheme.getMode();\n    var label = T('themeLabel', { mode: themeModeName(mode) });\n    document.querySelectorAll('.theme-toggle').forEach(function (btn) {\n      btn.title = label;\n      btn.setAttribute('aria-label', label);\n    });\n  }\n\n  function applyLang() {\n    document.documentElement.lang = (lang === 'en') ? 'en' : 'zh-CN';\n    document.title = T('docTitle');\n    document.querySelectorAll('[data-i18n]').forEach(function (el) {\n      const key = el.getAttribute('data-i18n');\n      const val = T(key);\n      if (val) el.textContent = val;\n    });\n    document.querySelectorAll('[data-i18n-ph]').forEach(function (el) {\n      const val = T(el.getAttribute('data-i18n-ph'));\n      if (val) el.setAttribute('placeholder', val);\n    });\n    document.querySelectorAll('[data-i18n-title]').forEach(function (el) {\n      const val = T(el.getAttribute('data-i18n-title'));\n      if (val) el.setAttribute('title', val);\n    });\n    const nextLabel = (lang === 'zh') ? 'EN' : '中文';\n    const topBtn = $('lang-toggle-top');\n    if (topBtn) {\n      topBtn.textContent = nextLabel;\n      topBtn.title = T('langTitle');\n    }\n    document.querySelectorAll('.auth-lang').forEach(function (el) {\n      el.textContent = nextLabel;\n      el.title = T('langTitle');\n    });\n    if (window.__cfdnsTheme) {\n      window.__cfdnsTheme.apply();\n      updateThemeButtons();\n    }\n    if (state.accounts.length || $('account-select')) {\n      renderAccountSelect();\n      renderAccounts();\n    }\n    renderRecords();\n    if (!$('record-modal').hidden) {\n      $('record-modal-title').textContent = state.editing ? T('editRecordTitle') : T('addRecordTitle');\n    }\n    updateRecordFields();\n    const aid = $('account-id').value;\n    if (aid) {\n      $('account-form-title').textContent = T('editAccount');\n      $('account-token').placeholder = T('tokenInputPhEdit');\n      $('account-cancel').hidden = false;\n      $('account-save').textContent = T('saveAccount');\n    } else {\n      $('account-form-title').textContent = T('addAccount');\n      $('account-token').placeholder = T('tokenInputPh');\n      $('account-cancel').hidden = true;\n      $('account-save').textContent = T('addAccount');\n    }\n  }\n\n  $('lang-toggle-top').addEventListener('click', function () {\n    setLang(lang === 'zh' ? 'en' : 'zh');\n  });\n  document.querySelectorAll('.auth-lang').forEach(function (btn) {\n    btn.addEventListener('click', function () {\n      setLang(lang === 'zh' ? 'en' : 'zh');\n    });\n  });\n  document.querySelectorAll('.theme-toggle').forEach(function (btn) {\n    btn.addEventListener('click', function () {\n      if (!window.__cfdnsTheme) return;\n      var mode = window.__cfdnsTheme.cycle();\n      updateThemeButtons();\n      toast(T('themeToast', { mode: themeModeName(mode) }));\n    });\n  });\n\n  /* ---------- 启动 ---------- */\n\n  setView(CF.view || 'login');\n  applyLang();\n  if (CF.view === 'dash') {\n    refreshAccounts(true);\n  }\n})();\n";

const CF_API = 'https://api.cloudflare.com/client/v4';
const ALLOWED_TYPES = ['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'NS', 'PTR', 'SRV', 'CAA'];
const PROXY_TYPES = ['A', 'AAAA', 'CNAME'];
const KV_KEY = 'config';
const COOKIE_AUTH = 'cfdns_auth';
const COOKIE_CSRF = 'cfdns_csrf';
const PBKDF2_ITER = 50000;
const AUTH_MAX_AGE = 604800;

class ApiError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function fail(message, status = 400) {
  throw new ApiError(message, status);
}

function tr(ctx, zh, en) {
  return ctx.lang === 'en' ? en : zh;
}

function jsonResponse(data, status = 200, headers = {}) {
  const h = Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  }, headers);
  return new Response(JSON.stringify(data), { status, headers: h });
}

function parseCookies(request) {
  const out = {};
  const raw = request.headers.get('Cookie') || '';
  raw.split(';').forEach(function (part) {
    const i = part.indexOf('=');
    if (i > 0) {
      const k = part.slice(0, i).trim();
      const v = part.slice(i + 1).trim();
      try { out[k] = decodeURIComponent(v); } catch (e) { out[k] = v; }
    }
  });
  return out;
}

function b64uEncode(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function b64uDecode(str) {
  let s = String(str).replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function timingSafeEqual(a, b) {
  a = String(a);
  b = String(b);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function randomToken(bytes) {
  return b64uEncode(crypto.getRandomValues(new Uint8Array(bytes)));
}

async function hashPassword(password, saltB64, iterations) {
  const iter = iterations || PBKDF2_ITER;
  const salt = saltB64 ? b64uDecode(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt, iterations: iter, hash: 'SHA-256' }, key, 256);
  return { salt: b64uEncode(salt), hash: b64uEncode(new Uint8Array(bits)), iterations: iter };
}

async function verifyPassword(password, stored) {
  if (!stored || !stored.salt || !stored.hash) return false;
  const r = await hashPassword(password, stored.salt, stored.iterations || PBKDF2_ITER);
  return timingSafeEqual(r.hash, stored.hash);
}

async function hmacSign(secret, data) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return b64uEncode(new Uint8Array(sig));
}

function normalizeConfig(cfg) {
  if (!cfg || typeof cfg !== 'object') cfg = {};
  if (!Array.isArray(cfg.accounts)) cfg.accounts = [];
  return cfg;
}

async function loadConfig(env) {
  const raw = await env.CFDNS_KV.get(KV_KEY, { type: 'json' });
  return normalizeConfig(raw);
}

async function saveConfig(env, cfg) {
  await env.CFDNS_KV.put(KV_KEY, JSON.stringify(cfg));
}

function accountsGet(cfg) {
  const out = [];
  for (const a of (cfg.accounts || [])) {
    if (!a || !a.id || !a.token) continue;
    const name = String(a.name || '').trim() || 'Unnamed';
    out.push({
      id: String(a.id),
      name: name,
      token: String(a.token),
      created_at: String(a.created_at || ''),
      token_updated: String(a.token_updated || ''),
    });
  }
  return out;
}

function activeAccountId(cfg) {
  const list = accountsGet(cfg);
  if (!list.length) return '';
  const active = String(cfg.active_account || '');
  for (const a of list) if (a.id === active) return active;
  return list[0].id;
}

function accountPublic(a, activeId) {
  const token = a.token;
  return {
    id: a.id,
    name: a.name,
    token_masked: token.length > 4 ? '••••••••' + token.slice(-4) : '••••',
    token_updated: a.token_updated,
    is_active: a.id === activeId,
  };
}

function findAccount(cfg, id) {
  const list = accountsGet(cfg);
  const active = activeAccountId(cfg);
  for (const a of list) if (a.id === active) return a;
  return null;
}

function isHttpsReq(req) {
  try { return new URL(req.url).protocol === 'https:'; } catch (e) { return true; }
}

async function makeAuthCookie(cfg, secure) {
  const exp = Date.now() + AUTH_MAX_AGE * 1000;
  const payload = String(exp);
  const sig = await hmacSign(cfg.secret, 'auth:' + payload);
  const sec = secure === false ? '' : '; Secure';
  return COOKIE_AUTH + '=' + payload + '.' + sig + '; Path=/; HttpOnly; SameSite=Lax' + sec + '; Max-Age=' + AUTH_MAX_AGE;
}

function clearAuthCookie(secure) {
  const sec = secure === false ? '' : '; Secure';
  return COOKIE_AUTH + '=; Path=/; HttpOnly; SameSite=Lax' + sec + '; Max-Age=0';
}

async function isAuthed(request, cfg) {
  if (!cfg || !cfg.password || !cfg.secret) return false;
  const c = parseCookies(request)[COOKIE_AUTH];
  if (!c) return false;
  const i = c.indexOf('.');
  if (i < 1) return false;
  const exp = c.slice(0, i);
  const sig = c.slice(i + 1);
  if (!/^[0-9]+$/.test(exp) || Number(exp) < Date.now()) return false;
  const expect = await hmacSign(cfg.secret, 'auth:' + exp);
  return timingSafeEqual(sig, expect);
}

function checkCsrf(ctx) {
  const sent = ctx.req.headers.get('X-CSRF-Token') || '';
  const cookie = ctx.cookies[COOKIE_CSRF] || '';
  if (!sent || !cookie || !timingSafeEqual(sent, cookie)) {
    fail(tr(ctx, 'CSRF 校验失败，请刷新页面后重试', 'CSRF check failed, please refresh and try again'), 403);
  }
}

async function cfApi(ctx, token, method, path, body = null, query = null) {
  const tokenValue = token || (function () {
    const a = findAccount(ctx.cfg);
    if (!a) fail(tr(ctx, '尚未配置 Cloudflare 账号，请先在「账号管理」中添加', 'No Cloudflare account configured. Add one in Account Manager first.'), 412);
    return a.token;
  })();
  let url = CF_API + path;
  if (query) {
    const qs = new URLSearchParams();
    for (const k of Object.keys(query)) {
      if (query[k] !== undefined && query[k] !== null && query[k] !== '') qs.set(k, String(query[k]));
    }
    const q = qs.toString();
    if (q) url += '?' + q;
  }
  const headers = {
    'Authorization': 'Bearer ' + tokenValue,
    'Accept': 'application/json',
    'User-Agent': 'Cloudflare-DNS-Manager-Worker/1.0',
  };
  let res;
  try {
    const init = { method: method, headers: headers };
    if (body !== null) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    res = await fetch(url, init);
  } catch (e) {
    fail(tr(ctx, '请求 Cloudflare 失败：', 'Cloudflare request failed: ') + e.message, 502);
  }
  let data = null;
  const text = await res.text();
  try { data = JSON.parse(text); } catch (e) {
    fail(tr(ctx, 'Cloudflare 返回异常（HTTP ', 'Cloudflare returned an invalid response (HTTP ') + res.status + tr(ctx, '）', ')'), 502);
  }
  if (!data || data.success !== true) {
    const list = (data && Array.isArray(data.errors) && data.errors.length)
      ? data.errors
      : [{ message: tr(ctx, '请求失败', 'request failed') }];
    const msgs = list.map(function (e) {
      let m = String((e && e.message) || 'unknown');
      if (e && e.code !== undefined) m += ' [' + e.code + ']';
      return m;
    });
    fail('Cloudflare: ' + msgs.join(tr(ctx, '；', '; ')), 400);
  }
  return data;
}

function validId(value, ctx) {
  const id = String(value || '').trim();
  if (!/^[0-9a-fA-F]{32}$/.test(id)) {
    fail(tr(ctx, '参数错误：非法 ID', 'Invalid parameter: bad ID'), 400);
  }
  return id;
}

function endsWith(str, suffix) {
  return suffix.length === 0 || (str.length >= suffix.length && str.slice(-suffix.length) === suffix);
}

function mapRecord(r) {
  const type = String((r && r.type) || '');
  let content = (r && r.content !== undefined && r.content !== null) ? String(r.content) : '';
  const data = r && r.data;
  if (content === '' && data && typeof data === 'object') {
    if (type === 'CAA') {
      content = String(data.flags ?? 0) + ' ' + String(data.tag ?? '') + ' ' + String(data.value ?? '');
      content = content.trim();
    } else if (type === 'SRV') {
      content = [data.priority ?? 0, data.weight ?? 0, data.port ?? 0, data.target ?? ''].join(' ').trim();
    }
  }
  return {
    id: String((r && r.id) || ''),
    type: type,
    name: String((r && r.name) || ''),
    content: content,
    ttl: Number((r && r.ttl) ?? 1),
    proxied: !!(r && r.proxied),
    priority: (r && r.priority !== undefined && r.priority !== null) ? Number(r.priority) : null,
    comment: String((r && r.comment) || ''),
  };
}

function buildPayload(ctx, input, zoneName) {
  const type = String(input.type || '').trim().toUpperCase();
  if (!ALLOWED_TYPES.includes(type)) {
    fail(tr(ctx, '不支持的记录类型', 'Unsupported record type'), 400);
  }
  let rawName = String(input.name || '').trim();
  if (rawName === '') {
    fail(tr(ctx, '请填写记录名称', 'Please enter a record name'), 400);
  }
  const zoneLower = zoneName.toLowerCase();
  const nameLower = rawName.toLowerCase();
  if (rawName === '@') {
    rawName = zoneName;
  } else if (nameLower !== zoneLower && !endsWith(nameLower, '.' + zoneLower)) {
    if (nameLower.indexOf('.') === -1 || nameLower[0] === '_') {
      rawName += '.' + zoneName;
    }
  }
  rawName = rawName.replace(/\.+$/, '');

  const content = String(input.content || '').trim();
  if (content === '') {
    fail(tr(ctx, '请填写记录内容', 'Please enter record content'), 400);
  }
  const ttl = Number(input.ttl ?? 1) | 0;
  if (ttl !== 1 && (ttl < 60 || ttl > 86400)) {
    fail(tr(ctx, 'TTL 需为 1（自动）或 60-86400 秒', 'TTL must be 1 (Auto) or 60-86400 seconds'), 400);
  }
  const proxied = !!input.proxied && PROXY_TYPES.includes(type);

  const payload = { type: type, name: rawName, ttl: ttl };
  if (PROXY_TYPES.includes(type)) payload.proxied = proxied;

  if (type === 'MX') {
    const pv = input.priority;
    if (pv === null || pv === undefined || pv === '' || !isFinite(Number(pv))) {
      fail(tr(ctx, 'MX 记录需要填写优先级（0-65535）', 'MX records require a priority (0-65535)'), 400);
    }
    const prio = Number(pv) | 0;
    if (prio < 0 || prio > 65535) {
      fail(tr(ctx, 'MX 优先级需在 0-65535 之间', 'MX priority must be between 0 and 65535'), 400);
    }
    payload.content = content;
    payload.priority = prio;
  } else if (type === 'CAA') {
    const parts = content.split(/\s+/);
    if (parts.length < 3 || !isFinite(Number(parts[0]))) {
      fail(tr(ctx, 'CAA 内容格式应为：flags tag value，例如 0 issue letsencrypt.org', 'CAA content must be: flags tag value, e.g. 0 issue letsencrypt.org'), 400);
    }
    payload.data = {
      flags: Number(parts[0]) | 0,
      tag: parts[1],
      value: parts.slice(2).join(' '),
    };
  } else if (type === 'SRV') {
    const parts = content.split(/\s+/);
    if (parts.length < 4 || !/^[0-9]+$/.test(parts[0]) || !/^[0-9]+$/.test(parts[1]) || !/^[0-9]+$/.test(parts[2])) {
      fail(tr(ctx, 'SRV 内容格式应为：优先级 权重 端口 目标，例如 10 5 8080 example.com', 'SRV content must be: priority weight port target, e.g. 10 5 8080 example.com'), 400);
    }
    const labels = rawName.split('.');
    if (labels.length < 3 || labels[0] === '' || labels[0][0] !== '_' || labels[1] === '' || labels[1][0] !== '_') {
      fail(tr(ctx, 'SRV 记录名称需形如 _service._proto.主机，例如 _http._tcp.example.com', 'SRV name must look like _service._proto.host, e.g. _http._tcp.example.com'), 400);
    }
    const service = labels.shift();
    const proto = labels.shift();
    payload.data = {
      service: service,
      proto: proto,
      name: labels.join('.'),
      priority: Number(parts[0]) | 0,
      weight: Number(parts[1]) | 0,
      port: Number(parts[2]) | 0,
      target: parts.slice(3).join(' '),
    };
  } else {
    payload.content = content;
  }
  return payload;
}

async function zoneNameOf(ctx, zoneId) {
  const r = await cfApi(ctx, null, 'GET', '/zones/' + zoneId);
  const name = String((r.result && r.result.name) || '');
  if (!name) fail(tr(ctx, '无法获取该域名的信息', 'Unable to get zone information'), 400);
  return name;
}

function randomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

function requireLogin(ctx) {
  if (!ctx.authed) {
    fail(tr(ctx, '未登录或会话已过期，请重新登录', 'Not signed in or session expired, please sign in again'), 401);
  }
}

function requireToken(ctx) {
  const a = findAccount(ctx.cfg);
  if (!a) {
    fail(tr(ctx, '尚未配置 Cloudflare 账号，请先在「账号管理」中添加', 'No Cloudflare account configured. Add one in Account Manager first.'), 412);
  }
  return a.token;
}

async function actionSetup(ctx) {
  if (ctx.cfg.password) {
    fail(tr(ctx, '系统已初始化，请直接登录', 'Already initialized, please sign in'), 400);
  }
  const password = String(ctx.input.password || '');
  if (password.length < 6) {
    fail(tr(ctx, '管理密码至少 6 位', 'Admin password must be at least 6 characters'), 400);
  }
  const token = String(ctx.input.token || '').trim();
  const accounts = [];
  let active = '';
  const now = new Date().toISOString();
  if (token !== '') {
    await cfApi(ctx, token, 'GET', '/zones', null, { per_page: 1 });
    const id = randomId();
    accounts.push({
      id: id,
      name: tr(ctx, '默认账号', 'Default account'),
      token: token,
      created_at: now,
      token_updated: now,
    });
    active = id;
  }
  const cfg = {
    password: await hashPassword(password),
    accounts: accounts,
    active_account: active,
    secret: randomToken(32),
    created_at: now,
  };
  await saveConfig(ctx.env, cfg);
  ctx.cfg = cfg;
  ctx.authed = true;
  ctx.extraHeaders.push('Set-Cookie: ' + (await makeAuthCookie(cfg, isHttpsReq(ctx.req))));
  return { ok: true };
}

async function actionLogin(ctx) {
  if (!ctx.cfg.password) {
    fail(tr(ctx, '系统尚未初始化', 'System is not initialized yet'), 400);
  }
  const ok = await verifyPassword(String(ctx.input.password || ''), ctx.cfg.password);
  if (!ok) {
    fail(tr(ctx, '密码错误', 'Wrong password'), 401);
  }
  ctx.extraHeaders.push('Set-Cookie: ' + (await makeAuthCookie(ctx.cfg, isHttpsReq(ctx.req))));
  return { ok: true };
}

function actionLogout(ctx) {
  ctx.extraHeaders.push('Set-Cookie: ' + clearAuthCookie(isHttpsReq(ctx.req)));
  return { ok: true };
}

async function actionChangePassword(ctx) {
  const cur = String(ctx.input.current || '');
  const next = String(ctx.input.new_password || '');
  if (!(await verifyPassword(cur, ctx.cfg.password))) {
    fail(tr(ctx, '当前密码错误', 'Current password is wrong'), 400);
  }
  if (next.length < 6) {
    fail(tr(ctx, '新密码至少 6 位', 'New password must be at least 6 characters'), 400);
  }
  ctx.cfg.password = await hashPassword(next);
  ctx.cfg.secret = randomToken(32);
  await saveConfig(ctx.env, ctx.cfg);
  ctx.extraHeaders.push('Set-Cookie: ' + (await makeAuthCookie(ctx.cfg, isHttpsReq(ctx.req))));
  return { ok: true };
}

function actionAccounts(ctx) {
  const list = accountsGet(ctx.cfg);
  const active = activeAccountId(ctx.cfg);
  return {
    ok: true,
    accounts: list.map(function (a) { return accountPublic(a, active); }),
    active: active,
  };
}

async function actionAccountAdd(ctx) {
  let name = String(ctx.input.name || '').trim();
  if (name === '') name = tr(ctx, '未命名账号', 'Unnamed account');
  const token = String(ctx.input.token || '').trim();
  if (token === '') {
    fail(tr(ctx, '请填写 API Token', 'Please enter an API Token'), 400);
  }
  await cfApi(ctx, token, 'GET', '/zones', null, { per_page: 1 });
  const list = accountsGet(ctx.cfg);
  for (const a of list) {
    if (a.token === token) {
      fail(tr(ctx, '该 Token 已存在于账号「', 'This token already exists in account "') + a.name + tr(ctx, '」', '"'), 400);
    }
  }
  const wasEmpty = list.length === 0;
  const id = randomId();
  const now = new Date().toISOString();
  ctx.cfg.accounts.push({
    id: id, name: name, token: token, created_at: now, token_updated: now,
  });
  if (wasEmpty || !ctx.cfg.active_account) ctx.cfg.active_account = id;
  await saveConfig(ctx.env, ctx.cfg);
  return { ok: true, id: id };
}

async function actionAccountUpdate(ctx) {
  const id = String(ctx.input.id || '').trim();
  if (id === '') {
    fail(tr(ctx, '缺少账号 ID', 'Missing account ID'), 400);
  }
  const name = String(ctx.input.name || '').trim();
  if (name === '') {
    fail(tr(ctx, '请填写账号名称', 'Please enter an account name'), 400);
  }
  const token = String(ctx.input.token || '').trim();
  const list = accountsGet(ctx.cfg);
  if (token !== '') {
    await cfApi(ctx, token, 'GET', '/zones', null, { per_page: 1 });
    for (const a of list) {
      if (a.id !== id && a.token === token) {
        fail(tr(ctx, '该 Token 已存在于账号「', 'This token already exists in account "') + a.name + tr(ctx, '」', '"'), 400);
      }
    }
  }
  let found = false;
  for (const a of ctx.cfg.accounts) {
    if (a && a.id === id) {
      a.name = name;
      if (token !== '') {
        a.token = token;
        a.token_updated = new Date().toISOString();
      }
      found = true;
      break;
    }
  }
  if (!found) {
    fail(tr(ctx, '账号不存在', 'Account not found'), 404);
  }
  await saveConfig(ctx.env, ctx.cfg);
  return { ok: true };
}

async function actionAccountDelete(ctx) {
  const id = String(ctx.input.id || '').trim();
  if (id === '') {
    fail(tr(ctx, '缺少账号 ID', 'Missing account ID'), 400);
  }
  const before = ctx.cfg.accounts.length;
  ctx.cfg.accounts = ctx.cfg.accounts.filter(function (a) { return !(a && a.id === id); });
  if (ctx.cfg.accounts.length === before) {
    fail(tr(ctx, '账号不存在', 'Account not found'), 404);
  }
  if (ctx.cfg.active_account === id) {
    const list = accountsGet(ctx.cfg);
    ctx.cfg.active_account = list.length ? list[0].id : '';
  }
  await saveConfig(ctx.env, ctx.cfg);
  return { ok: true };
}

async function actionAccountSetActive(ctx) {
  const id = String(ctx.input.id || '').trim();
  if (id === '') {
    fail(tr(ctx, '缺少账号 ID', 'Missing account ID'), 400);
  }
  const list = accountsGet(ctx.cfg);
  let ok = false;
  for (const a of list) if (a.id === id) { ok = true; break; }
  if (!ok) {
    fail(tr(ctx, '账号不存在', 'Account not found'), 404);
  }
  ctx.cfg.active_account = id;
  await saveConfig(ctx.env, ctx.cfg);
  return { ok: true };
}

async function actionZones(ctx) {
  await requireToken(ctx);
  const zones = [];
  let page = 1;
  for (let i = 0; i < 20; i++) {
    const r = await cfApi(ctx, null, 'GET', '/zones', null, { per_page: 50, page: page });
    for (const z of (r.result || [])) {
      zones.push({
        id: String(z.id || ''),
        name: String(z.name || ''),
        status: String(z.status || ''),
        paused: !!z.paused,
      });
    }
    const totalPages = Number((r.result_info && r.result_info.total_pages) || 1);
    if (page >= totalPages) break;
    page++;
  }
  return { ok: true, zones: zones };
}

async function actionRecords(ctx) {
  await requireToken(ctx);
  const zone = validId(ctx.input.zone, ctx);
  const page = Math.max(1, parseInt(ctx.input.page, 10) || 1);
  const perPage = Math.min(200, Math.max(1, parseInt(ctx.input.per_page, 10) || 100));
  const query = { page: page, per_page: perPage, order: 'name', direction: 'asc' };
  const type = String(ctx.input.type || '').trim().toUpperCase();
  if (type !== '' && ALLOWED_TYPES.includes(type)) query.type = type;
  const r = await cfApi(ctx, null, 'GET', '/zones/' + zone + '/dns_records', null, query);
  const records = [];
  for (const rec of (r.result || [])) if (rec && typeof rec === 'object') records.push(mapRecord(rec));
  const info = r.result_info || { page: page, total_pages: 1, total_count: records.length };
  const zoneName = await zoneNameOf(ctx, zone);
  return { ok: true, records: records, info: info, zone: zoneName };
}

async function actionSaveRecord(ctx) {
  await requireToken(ctx);
  const zone = validId(ctx.input.zone, ctx);
  const zoneName = await zoneNameOf(ctx, zone);
  const payload = buildPayload(ctx, ctx.input, zoneName);
  const idRaw = String(ctx.input.id || '').trim();
  let r;
  if (idRaw !== '') {
    const id = validId(idRaw, ctx);
    r = await cfApi(ctx, null, 'PUT', '/zones/' + zone + '/dns_records/' + id, payload);
  } else {
    r = await cfApi(ctx, null, 'POST', '/zones/' + zone + '/dns_records', payload);
  }
  const result = (r.result && typeof r.result === 'object') ? r.result : {};
  return { ok: true, record: mapRecord(result) };
}

async function actionDeleteRecord(ctx) {
  await requireToken(ctx);
  const zone = validId(ctx.input.zone, ctx);
  const id = validId(ctx.input.id, ctx);
  await cfApi(ctx, null, 'DELETE', '/zones/' + zone + '/dns_records/' + id);
  return { ok: true };
}

async function dispatch(ctx) {
  const action = String(ctx.input.action || '');
  if (action === 'setup') {
    checkCsrf(ctx);
    return actionSetup(ctx);
  }
  if (action === 'login') {
    checkCsrf(ctx);
    return actionLogin(ctx);
  }
  if (action === 'logout') {
    return actionLogout(ctx);
  }
  requireLogin(ctx);
  checkCsrf(ctx);
  switch (action) {
    case 'change_password': return actionChangePassword(ctx);
    case 'accounts': return actionAccounts(ctx);
    case 'account_add': return actionAccountAdd(ctx);
    case 'account_update': return actionAccountUpdate(ctx);
    case 'account_delete': return actionAccountDelete(ctx);
    case 'account_set_active': return actionAccountSetActive(ctx);
    case 'zones': return actionZones(ctx);
    case 'records': return actionRecords(ctx);
    case 'save_record': return actionSaveRecord(ctx);
    case 'delete_record': return actionDeleteRecord(ctx);
    default: fail(tr(ctx, '未知操作', 'Unknown action'), 400);
  }
}

function buildResponseHeaders(extra, contentType) {
  const headers = new Headers();
  headers.set('Content-Type', contentType || 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  for (const line of (extra || [])) {
    const idx = line.indexOf(':');
    if (idx > 0) headers.append(line.slice(0, idx).trim(), line.slice(idx + 1).trim());
  }
  return headers;
}

function renderPage(initial) {
  const safe = JSON.stringify(initial)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  return HTML_HEAD +
    '<script>\nwindow.CFDNS = ' + safe + ';\n</script>\n<script>' +
    MAIN_JS + '</script>\n</body>\n</html>';
}

function pickLang(request, cookies, input) {
  const v = String((input && input.lang) || cookies.cfdns_lang || '').toLowerCase();
  if (v === 'zh' || v === 'en') return v;
  const al = (request.headers.get('Accept-Language') || '').toLowerCase();
  if (al !== '') return al.startsWith('zh') ? 'zh' : 'en';
  return 'zh';
}

function missingKvResponse() {
  const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CFDNS Admin</title></head>' +
    '<body style="font-family:system-ui;padding:24px;background:#0b1120;color:#e5edf8;line-height:1.6">' +
    '<h2>缺少 KV 绑定 / Missing KV binding</h2>' +
    '<p>请在 Cloudflare Worker 设置里绑定 KV 命名空间，变量名为 <code>CFDNS_KV</code>。<br>' +
    'Bind a KV namespace named <code>CFDNS_KV</code> in Worker Settings → Bindings.</p></body></html>';
  return new Response(html, { status: 500, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!env || !env.CFDNS_KV) {
      if (request.method === 'POST') {
        return jsonResponse({ ok: false, error: 'Missing KV binding CFDNS_KV' }, 500);
      }
      return missingKvResponse();
    }

    const cookies = parseCookies(request);
    const method = request.method.toUpperCase();

    if (method === 'POST') {
      let input = {};
      try {
        const raw = await request.text();
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') input = parsed;
        }
      } catch (e) {
        input = {};
      }
      const ctx = {
        req: request,
        env: env,
        cookies: cookies,
        input: input,
        lang: pickLang(request, cookies, input),
        extraHeaders: [],
        cfg: null,
        authed: false,
      };
      try {
        ctx.cfg = await loadConfig(env);
        ctx.authed = await isAuthed(request, ctx.cfg);
        const data = await dispatch(ctx);
        return new Response(JSON.stringify(data), {
          status: 200,
          headers: buildResponseHeaders(ctx.extraHeaders),
        });
      } catch (e) {
        const status = (e instanceof ApiError) ? e.status : 500;
        const msg = (e instanceof ApiError)
          ? e.message
          : tr(ctx, '服务器内部错误', 'Internal server error');
        return new Response(JSON.stringify({ ok: false, error: msg }), {
          status: status,
          headers: buildResponseHeaders(ctx.extraHeaders),
        });
      }
    }

    if (method !== 'GET' && method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405 });
    }

    const lang = pickLang(request, cookies, null);
    const ctx = { req: request, env: env, cookies: cookies, lang: lang };
    try {
      ctx.cfg = await loadConfig(env);
    } catch (e) {
      return jsonResponse({ ok: false, error: 'KV read failed: ' + e.message }, 500);
    }
    ctx.authed = await isAuthed(request, ctx.cfg);
    const hasPassword = !!(ctx.cfg.password && ctx.cfg.password.hash);
    const view = !hasPassword ? 'setup' : (ctx.authed ? 'dash' : 'login');
    const tokenSet = accountsGet(ctx.cfg).length > 0;

    let csrf = cookies[COOKIE_CSRF] || '';
    let csrfCookie = '';
    if (!csrf || csrf.length < 20) {
      csrf = randomToken(24);
      csrfCookie = COOKIE_CSRF + '=' + csrf + '; Path=/; HttpOnly; SameSite=Lax' + (url.protocol === 'https:' ? '; Secure' : '') + '; Max-Age=31536000';
    }
    const html = renderPage({ view: view, csrf: csrf, tokenSet: tokenSet });
    const headers = buildResponseHeaders(csrfCookie ? ['Set-Cookie: ' + csrfCookie] : [], 'text/html; charset=utf-8');
    headers.set('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; form-action 'self'");
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'DENY');
    headers.set('Referrer-Policy', 'no-referrer');
    return new Response(method === 'HEAD' ? '' : html, { status: 200, headers: headers });
  },
};
