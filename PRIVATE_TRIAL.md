# TraceLeaf · 单人限时试用

此配置供一名可信评审在一台独立 Linux 主机上使用。Project 2 可从另一个仓库独立运行，无需把原始论文数据库搬到服务器。应用监听 `127.0.0.1:4178`，由同机 Caddy 提供 HTTPS。正式启动前仍需核对域名、证书、主机隔离能力和模型账号。发布与发邀请是两个独立步骤。

## 1　主机与域名

- 假定使用全新的 Ubuntu 24.04 x86-64 虚拟机。4 核、8 GB、50 GB 系统盘是建议的起步规格。推理调用外部 API，无需 GPU。保留手动销毁前的主机、网络、云盘与域名费用预算。
- 使用自己控制的子域名。DNS 的 A 记录指向主机公网 IPv4。只有 IPv6 可正确访问时才配 AAAA。[DNSPod 添加记录](https://cloud.tencent.com/document/product/1427/56180)
- 对外开放 TCP 80 和 443。仅允许自己的管理来源访问 SSH。4178 仅限回环。参阅 [Caddy 自动 HTTPS 条件](https://caddyserver.com/docs/automatic-https)。
- 默认运行可交互的回放版，无需密钥。实时版上线前请确认运营者、账号、实际用户及服务使用均符合 [OpenAI 支持地区](https://developers.openai.com/api/docs/supported-countries)和适用条款。云主机所在地区只决定部署位置。

## 2　先确认环境

以下示例假定新主机上的源码根目录为 `/opt/traceleaf/explore`，包含 `app.py`。仅上传本项目的独立源码包。请勿上传开发机 HOME、运行目录、录屏交接包、.env 或 Git 历史。使用专用账号 `traceleaf`，HOME 为 `/var/lib/traceleaf`。先按 [README](README.md) 准备 Python 3.12、系统可用的 Node 24、npm、Chromium 依赖、OpenSSL、bubblewrap、util-linux 和 Caddy。构建阶段让专用账号有权写入应用目录，正常运行时交给 systemd 设置只读挂载。

在新机上以管理员身份完成一次性准备。若已有同名账号、域名、服务或配置，先核对归属。

```bash
sudo useradd --system --create-home --user-group --home-dir /var/lib/traceleaf --shell /usr/sbin/nologin traceleaf
sudo chown -R traceleaf:traceleaf /opt/traceleaf/explore
cd /opt/traceleaf/explore
sudo -u traceleaf -H python3 -m venv .venv
sudo -u traceleaf -H .venv/bin/python -m pip install -r requirements.txt
sudo .venv/bin/python -m playwright install-deps chromium
sudo -u traceleaf -H .venv/bin/python -m playwright install chromium
sudo -u traceleaf -H npm --prefix web ci
sudo -u traceleaf -H npm --prefix web run build
sudo -u traceleaf -H .venv/bin/python deploy/preflight.py
sudo -u traceleaf -H .venv/bin/python tests/visitor_smoke.py
sudo -u traceleaf -H .venv/bin/python tests/visitor_browser.py
```

预检重跑一份已归档分析，比较数值并使用 Chromium 离线渲染。第二项模拟私密访问与额度策略。第三项在回环端口临时启动 HTTPS 代理，验证访客登录、同一任务断线恢复、SVG 导出、上传和确认。试验中使用临时证书，额度状态另用测试数据，均不发出模型请求。若用户命名空间、bubblewrap 或 Chromium 沙箱不可用，保持隔离约束，改用兼容的宿主环境。

完整论文阅读需要另外缓存公开预印本。源码包只有题录和校验记录。在专用账号下执行下面两条命令并核对 9 份文件，若预印本版本不同，先核实原文页码。公开原文没有打包再分发。

```bash
sudo -u traceleaf -H .venv/bin/python prepare_readings.py
sudo -u traceleaf -H .venv/bin/python deploy/preflight.py --require-pdfs
```

## 3　启动私密回放版

在 `/opt/traceleaf/explore` 操作，外部域名使用实际名称。到期时间按评审窗口决定，使用含时区的固定 ISO 时间。首次配置程序会创建 `/etc/traceleaf`，拒绝覆盖原目录。若先前已存在，核对现有配置，保留原邀请与账本。

```bash
read -rp 'Review hostname: ' HOST
read -rp 'Expiry with UTC offset (YYYY-MM-DDTHH:MM:SS+08:00): ' UNTIL
sudo /usr/bin/python3 deploy/configure.py --host "$HOST" --until "$UNTIL"
sudo install -m 0644 deploy/traceleaf.service /etc/systemd/system/traceleaf.service
sudo systemd-analyze verify /etc/systemd/system/traceleaf.service
sudo systemctl daemon-reload
sudo systemctl enable --now traceleaf.service
sudo systemctl status traceleaf.service --no-pager
```

在 Caddy 的现有配置中加入 [Caddyfile.example](deploy/Caddyfile.example) 的站点块，将示例域名改为 `$HOST` 的真实值。保留已有站点。核对配置后重载并从外部网络检查。

```bash
sudo caddy validate --adapter caddyfile --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
curl -sS -o /dev/null -w '%{http_code}\n' "https://$HOST/api/session"
```

未登录应得到 401。再用无痕浏览器访问 `https://实际域名/?home`，用户名为 `reviewer`，密码保存在 `/etc/traceleaf/access`，只在安全的私人终端查看。通过独立渠道交给获邀人。不得将密码放进网址、录屏、仓库或公开说明。服务以 [systemd 凭据](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html)加载密码。

试用者可查看归档、悬停、拖拽、编辑样式和导出。新模型分析、论文问答和研究向导关闭。回放模式仍可明确确认上传表格，上传内容会存到主机。请只用公开或获授权的数据。

## 4　确认条件后启用实时版

由管理员在可信主机的本地终端准备独立项目密钥。`/etc/traceleaf/api_key` 只能含专用密钥，不含变量名。通过隐蔽输入写入全新文件，不要将真实值贴在命令中。以下命令没有替换已有凭据的能力。

```bash
sudo /usr/bin/python3 - <<'PY'
import getpass, os
if not os.isatty(os.open("/dev/tty", os.O_RDONLY)):
    raise SystemExit("Use a private interactive terminal.")
key = getpass.getpass("Dedicated trial key: ").strip()
if not key or not key.isascii() or any(c.isspace() for c in key):
    raise SystemExit("Invalid input.")
with os.fdopen(os.open("/etc/traceleaf/api_key", os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as f:
    f.write(key)
PY
sudo install -D -m 0644 deploy/live.conf /etc/systemd/system/traceleaf.service.d/live.conf
sudo systemctl daemon-reload
sudo systemctl restart traceleaf.service
```

启用前确保试用双方理解数据发送范围。每次新分析由访客核对数据与单次估算上限，默认 2 美元。论文问答单次上限 0.50 美元，研究向导单次上限 0.20 美元。全局合计最多按 20 美元估算预留。该限额由软件按内置价目执行，最终金额请以服务商账单为准。使用独立项目密钥和用量告警。上线前另用开发环境测试模型连通性和实际费用，避免耗用评审账本。专用账本保存在 `/var/lib/traceleaf/.local/state/whales-visitor/budget.sqlite`。不确定的请求保留预留额。重启不应改变到期时间或清空账本。

## 5　发链接前和试用结束后

1. 外部网络确认可信证书、未登录 401、正确登录后八条历史案例、PDF、悬停、导出、追问确认。外部应无法直连 4178。未完成实时验证时明确标注 **Interactive replay**。
2. 验证域名、过期以及金额不足时的处理。弱网重连只读原任务。首次提交若未收到运行编号，先查看 **Analyses**，避免重复付费。
3. 到期后服务拒绝新访问，已经开始执行的任务可能继续计费。试用结束后先停止服务，再按约定处理已存数据、撤销密钥、移除反代和 DNS 记录，核实后释放不再保留的收费资源。停机与销毁的区别见[腾讯云退还实例说明](https://cloud.tencent.com/document/product/213/52520)。
4. 需要从实时版回退时先停止服务，将 `live.conf` 移出 systemd 的 drop-in 目录，重新加载配置并启动回放版。保留原账本。
