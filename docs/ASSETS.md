# 素材与依赖清单

|内容|制作与来源|使用范围|
|---|---|---|
|长明便利店、人物、天气、道具、鸡舍|本项目用 Canvas 路径、颜色和数学动画绘制，见 client/scene.js|三端源代码与打包结果|
|头像与图标|client/avatar.js 和 client/icons.js 以项目自绘矢量路径构成，小游戏头像复用配色|无外部图片、图标库或品牌素材|
|短门铃|client/app.js 的 Web Audio 合成音，scripts/mini.js 生成单声道 PCM bell.wav|无采样或外部音源，允许静音|
|文本和剧情|依用户提供的 V1.0 基线编写的角色、情节与规则|游戏及测试，无外部模型请求|
|界面字体|系统字体，网页声明可选 Noto CJK，小游戏使用宿主字体|不分发字体文件|
|测试截图|Playwright 控制本机 Chromium 运行本项目产生|evidence/ 下仅作测试记录，非平台实机截图|

无第三方图片、音乐、角色或购买的素材。当前仅有交互提示音，环境音和原创配乐尚未制作。素材源文件随项目一并交付，不附加开源许可。项目名称与商标、原创内容权属及商业使用范围仍待发布前法务核查。

## 工程工具

运行服使用 Node.js 24 自带 SQLite。构建使用 esbuild 0.28.2（MIT），测试使用 playwright-core 1.66.0（Apache-2.0）及系统 Chromium。精确版本与平台可选依赖见 package-lock.json。工具本体、浏览器及 node_modules 不进入交付包。npm 安装后的许可证见 node_modules/esbuild/LICENSE.md 和 node_modules/playwright-core/LICENSE。项目无第三方运行时 JS 库。官方接口类型只供核验，未复制到产品。
