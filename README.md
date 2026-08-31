# 出口画像实验室

零第三方运行时依赖的 IP 质量和浏览器环境一致性检测网页。

在线访问：[https://0x0bb9.github.io/ip-quality-dashboard/](https://0x0bb9.github.io/ip-quality-dashboard/)

## 检测内容

- 通过浏览器直接访问 `https://ipinfo.io/json` 获取公网出口、城市、国家、ASN 和 IP 位置时区。
- 根据 ASN 组织名称做明确标注的“机房/托管网络”启发式识别。
- 对比 IP 位置时区与浏览器系统时区。
- 对比 IP 国家与浏览器首选语言。
- 使用不依赖外部 STUN 服务的 WebRTC 本地候选检测，避免额外访问第三方域名。
- 展示每条规则的分值、证据和完整 JSON 报告。

网页不会把没有数据源支持的结果伪装成已通过：

- 代理/VPN 检测需要商业 IP 情报源，当前显示“未接入商业数据源”。
- 滥用历史需要对应数据库，当前显示“未接入滥用数据库”。
- WebRTC 未观察到额外地址，不等于不存在其他设备指纹。

## 运行

这是一个独立的本地网页项目。需要 Node.js 18 或更高版本，不需要执行 `npm install`。

推荐后台启动：

```bash
cd /Users/sky/Desktop/task/isolate/ip-quality-dashboard
./start.sh
```

停止后台服务：

```bash
./stop.sh
```

也可以保持 Terminal 窗口打开，直接前台运行：

```bash
cd /Users/sky/Desktop/task/isolate/ip-quality-dashboard
node server.mjs
```

浏览器打开：

```text
http://127.0.0.1:4173
```

不访问外网的演示模式：

```text
http://127.0.0.1:4173/?demo=1
```

## 网络要求

真实检测时，浏览器需要能够通过 HTTPS 访问：

```text
域名：ipinfo.io
协议：TCP
端口：443
```

页面请求由浏览器直接发往 IPinfo，因此检测到的是浏览器所在设备的公网出口。不要把请求改成部署服务器代请求，否则部署在远端时得到的将是服务器出口 IP。

无账号公共接口可能出现共享限流。页面会把 HTTP `429` 明确显示为“查询服务限流”，不会判断为网络不通。正式部署建议接入自有 `whoami` 服务，再按需求购买或自建 ASN、代理和滥用情报数据。

## 测试

```bash
node --test
```

## 部署

推送到 `main` 分支后，GitHub Actions 会自动将静态网页部署到 GitHub Pages。部署配置位于 `.github/workflows/deploy-pages.yml`。

风险分数是本项目本地、可解释的排查规则，不代表任何第三方平台的风控结论，也不应用于规避平台规则。
