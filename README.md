# 末日不打烊 · 0.1.0 试玩版

2030 年 12 月 1 日，长明街。全球基础设施连锁失效后的第 91 天，接手一间停业的便利店。角色资料是虚构设定，昵称和外观不改变能力。

|开门|来客|街区接力|
|---|---|---|
|![开始](evidence/start.png)|![经营](evidence/shop.png)|![救援](evidence/street.png)|

## 试玩

交付压缩包内的 `dist/changming.html` 是独立单机版。解压后用允许脚本和本机存储的现代浏览器打开。若设备限制本地文件，可在解压目录运行下方服务。两种模式的存档分开，单机进度不会导入联机世界。

**联机测试服**使用 Node.js 24.22.3，运行无需安装外部库。在项目根目录执行以下命令，浏览器访问 <http://127.0.0.1:3000/>。退出页面后可用原浏览器继续。关闭服务用 Ctrl+C，重新启动读取同一数据库。

```sh
node server/index.js
```

1. 开门前可点设定角色、随机或跳过。先收留第一位来客，再和下一位交换。点探索，去居民楼，带回建材。点建设，修好卷闸门应对夜间风险。
2. 在居民页选择分工或谈心。承诺要等后续日结才能兑现。剧情决定会写入记忆。仓储页可加工、播种、回收或养鸡。22 时自动结算，也可以提前过夜。
3. 点开店进度查看店铺手记和成长足迹。第一茬收获、两件拾遗、探索地铁、完成安置点接力分别开放新地点。点街区可做救援或修灯，单店也能完工。
4. 验证异步协作可用两个独立浏览器配置连接同一服务。两家店都收留首位来客，第一店在街区刷新后发起邀请，第二店刷新、核实后选择是否迁出。寻亲双方在生成时已是手足。拒绝后均可正常经营。另可体验参观、赠送和挂单。
5. 测试服最多十店，匿名凭证保存在客户端。清除浏览数据会失去访问权。另建测试世界请指定新路径，例如 `DB_PATH=var/street2.sqlite PORT=3100 node server/index.js`。不覆盖旧库。

## 从源码复建

在新目录安装锁定的构建与测试工具。自动化浏览器测试默认使用 /usr/bin/chromium，可设置环境变量 CHROME 指向已安装的 Chromium。普通试玩无需 Playwright。

```sh
npm ci --no-audit --no-fund
npm run build
npm run verify
npm run bench
```

- `build` 生成独立 HTML、联机网页静态资源 dist/web、微信 dist/wx、抖音 dist/tt。联机网页需要同源 /api 服务，本机 Node 服务直接提供 client 源模块。小游戏默认为单机，联机地址配置和测试步骤见[平台说明](docs/PLATFORM.md)。
- `verify` 依次构建、执行自动化测试、复演单人指令、执行无画面模拟、测试三种视口及断网版。会更新 dist 和 evidence 中对应的文件，不写入游戏存档。
- `npm run sim` 单独重建模拟证据。单种子示例为 `SIM_DIR=var/replay node scripts/sim.js 91`。用 `gzip -dc var/replay/sim-first.jsonl.gz | head` 阅读原始事件。
- `bench` 使用本地隔离库生成十店并发报告。库存、耗时和冲突率随事务顺序变化。

## 工程导航

|用途|说明|
|---|---|
|需求与范围|[原始追踪](docs/TRACKING.md) · [验收状态与已知问题](docs/STATUS.md)|
|验证证据|[测试记录](docs/TESTING.md) · [模拟器实验](docs/SIM.md) · [因果样本](evidence/sim-stories.md) · [并发与经济](docs/BENCH.md)|
|玩法与扩展|[架构及维护](docs/MAINTENANCE.md) · [交互契约](docs/API.md) · [人物故事](docs/STORIES.md) · [邻里规则](docs/SOCIAL.md)|
|安装与运营|[服务、数据库、备份恢复](docs/SERVER.md) · [双端导入与核验记录](docs/PLATFORM.md) · [资产来源](docs/ASSETS.md)|

当前为受控开发环境中的可玩版本。没有正式账号、审核结论、商业化或对外发布。禁止将匿名测试服务直接作为生产环境。
