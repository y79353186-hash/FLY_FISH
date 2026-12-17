# 双端小游戏联调记录

## 生成与导入

Node 24，在仓库根目录执行。默认输出是独立单机调试包，不需要域名、账户或后端。切换模式会重新生成同一路径的产物。

```sh
npm ci
node scripts/mini.js
node --test tests/mini.test.js
# 仅生成联机版，示例域名须改成已授权并完成配置的自有 HTTPS 源
MINI_ORIGIN=https://example.org node scripts/mini.js
```

|宿主|导入根目录|联调办法|
|---|---|---|
|微信开发者工具|dist/wx|选择小游戏导入，使用授权的测试 AppID，在项目详情核实原生游戏模式、竖屏、基础库、请求域名及隐私配置。|
|抖音开发者工具|dist/tt|在小游戏页导入，补填项目名与授权的测试 AppID。官方工具概览注明测试号仅支持预览调试，不能上传。|

每个包内有独立入口 game.js、竖屏 game.json、开发工具 project.config.json 和短门铃 bell.wav。音效由 scripts/mini.js 本地合成两个衰减正弦音，无外部采样、授权费或音频传输。构建不含真实 AppID、应用密钥、证书和开发工具上传动作。请在副本配置 AppID，下一次构建会覆盖 project.config.json。

- 代码通过 esbuild 输出 IIFE，目标语法 ES2018，JS 引擎仍需支持 Object.fromEntries 等内建函数。单机打包 core/game.js，联机只打包交互、绘制和公开规则说明。无 DOM 依赖，首个 createCanvas 用作主屏。微信读取 getWindowInfo，抖音读取 getSystemInfoSync。以安全区及菜单位置预留顶部，绘图像素比封顶 2。动画刷新间隔约 65 ms 是开发参数，未测真机达成率。减弱动效后只在状态变化时绘制。
- 点击创建店主后点按各项切换，支持输入、随机或跳过。菜单过长时分页。来客邀请 → 探索任一地点 → 自己去 → 带回 → 来客交换 → 建设货架。设置可修改外观和音效，店志可看经历与拾遗。过夜自动结算。邻里可单人修灯，联机开启互访、交易与跨店故事。
- 单机在每次行动从本地快照恢复、校验、执行并整体写入。读写失败时显示重试，禁止覆盖损坏的原件。仅使用当前设备内的调试存档，不保证跨机恢复。长期存档随历史增长。超过 24 万个 UTF-16 代码单元后分片写入，每片最多 24 万单元、每槽 5 片，两个槽交替，仅在分片全部写完后切换索引。读回校验散列用于发现意外损坏。达到调试上限或宿主拒绝写入会保留上次进度。正式运营前需验证低可用空间、系统回收和超长档策略。
- 联机源只接收无路径、端口或凭证的 HTTPS 源。本机模拟测试可以直接使用内存 HTTP 适配。线上代理须支持 /api/nonce、/api/join、/api/state、/api/act，保留 Authorization，禁缓存、禁跨域重定向。联机与单机分键，不传单机档。原生缓存只保留会话、版本、未确认意图与随机重试键，重连按原键重发，冲突先刷新。切后台暂停绘制与音效，回前台时主界面刷新。收到会话过期提示需测试管理员排查，未实现账户迁移或找回。
- 服务器为原型匿名会话，尚未绑定平台身份。禁止直接向公网开放。详见 [服务说明](SERVER.md)。

## 2026-12-17 核验范围

**抖音**

- 已读取[开发指南](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/dev-guide/bytedance-mini-game)、[小游戏配置](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/framework/mini-game-configuration)、[开发工具概览](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/dev-tools/mini-app-developer-instrument)、[API 概览](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/overview)的页面正文。开发指南列出三份必需代码及配置文件，说明小游戏没有浏览器 DOM，首个 Canvas 上屏。配置文档规定 portrait 竖屏，networkTimeout.request 单位毫秒。开发指南对 IDE 1.1.0 及以上列出的普通未分包代码包上限为 20 MB，本原型未分包。实际上传大小仍以当次官方工具为准。
- 部分 API 详情页只返回外壳，另核对 [@douyin-minigame/api-typings 1.4.0](https://www.npmjs.com/package/@douyin-minigame/api-typings/v/1.4.0) 的 Canvas、onTouchEnd、request、存储、软键盘、login、shareAppMessage 等声明。触点支持 screenX、screenY，request 回包兼容字符串与对象。tt.login 区分登录状态及临时凭证，不将匿名设备凭证当作用户身份。

**微信**

- [小游戏开发指南](https://developers.weixin.qq.com/minigame/dev/guide/)及 [wx.createCanvas](https://developers.weixin.qq.com/minigame/dev/api/render/canvas/wx.createCanvas.html)、[wx.request](https://developers.weixin.qq.com/minigame/dev/api/network/request/wx.request.html) 从当前环境重试仍被代理拒绝 CONNECT 403。未能直接核验微信最新包体、域名、审核和运营规则。
- 核对微信团队 [minigame-api-typings 3.8.24](https://www.npmjs.com/package/minigame-api-typings/v/3.8.24) 和[官方示例工程配置](https://github.com/wechat-miniprogram/minigame-demo/blob/master/project.config.json)。类型声明显示 wx.getWindowInfo 需基础库 2.25.3，触点使用 clientX、clientY。wx.setStorageSync 注释列出单键 1 MB、总量 10 MB，系统可能清理缓存。wx.login 返回临时 code，wx.shareAppMessage 可调起分享。这些接口信息不能替代当前政策和真机验证。

## 自动验证与未完成项

1. tests/mini.test.js 使用两种 Node VM 模拟宿主，输入 390×844 和 320×568，走两份实际编译代码。验证原生触点、键盘、角色、收留、探索中途重启、交换、修复、自动结算、离线写失败回退。另将联机适配层接到本机真实 HTTP 与 SQLite，模拟建档及行动提交后丢包，核实重试结果。另将微信、抖音联机编译产物接入同一 SQLite 测试世界，通过模拟触控刷新、赠送、双向确认寻亲，验证跨店转移。大档测试包含分片写入中断和损坏检测。
2. 产物字节数为构建脚本对四份文件的求和，不代表正式包压缩体积。暂未调用平台工具、登录或分享，未完成真机内存、帧率、启动、字体、音频、安全区、域名及弱网验证。模拟宿主测试不能证明平台兼容。登录、分享、审核、正式上线均尚未完成。
3. 取得授权后，分别用官方开发工具检查项目与基础库，在代表性 Android 和 iOS 实机验证冷启动、触控、前后台与恢复、断线、重复提交、低电量、存档容量。登录流程需要独立后端按平台换取会话，密钥仅置于服务端，测试过期、拒绝、身份解绑和多端切换。分享须用户主动发起，检查取消路径与防泄露，禁止附带档案或凭证。联调前不要打开真实账号入口。
4. 发布前分别复核最新政策、实名与防沉迷、适龄社交、内容审核与举报、个人信息收集和删除、知识产权与资质、备案、安全及灾备。根据实测确定性能预算与容量，授权后才能上传送审。此工程没有付费、广告或发布流水线。
