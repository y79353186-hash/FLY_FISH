# 邻里协议与数据

`state.social` 由 `neighborhood(g,s)` 只读生成，返回本店 `offer`、`blocked`（数字店号列表）、`giftsLeft`、`project:{progress,goal,mine,done}` 和 `neighbors`。每个邻店含 `{id,level,buildings,residents,offer,kin,request}`。id 从 0 开始，界面显示第 id+1 店。level 是已修设施等级之和，buildings 是供异步参观的设施等级副本，residents 是居民数。offer 为空或 `{give,want,id}`，两种资源 key 以挂单方为准。kin 为空、clue（寻亲线索）、sent（已邀请）、received（获邀）、reunited（已团聚）。request 为邀请编号或 null。

|action|说明|
|---|---|
|`{type:'gift',to,item}`|给店号 to 送 1 件 item；每天每店可送 3 件|
|`{type:'offer',give,want}`，`{type:'cancel'}`|挂出或撤回一比一交换；每店一单，不冻结库存，替换产生新编号|
|`{type:'trade',to,id}`|按邻店 offer.id 成交，当场验证双方余量与容量|
|`{type:'kin',to}`|本店邀请邻店的亲属来本店居住|
|`{type:'kin',to,accept:邻店.request}`|仅收到邀请后可同意，本店的亲属搬去邀请者处|
|`{type:'decline',to}`|拒绝或撤回邀请|
|`{type:'block',to}`，`{type:'unblock',to}`|双向隐藏，屏蔽取消尚未确认的邀请|
|`{type:'report',to}`|登记待审核记录，不开放自由文本|
|`{type:'donate'}`|捐 1 建材修复街角路灯，单人也能修完，完成后每店防护 +1|

公开内容仅有系统生成字段，不包含玩家资料、别店库存、故事、精确参与者或举报信息。街区寻亲栏按世界中已存在的双向亲属关系和在住身份匹配，线索仅投给两方。双方店主分两次确认。人物依照年龄、意愿、体力、情绪与当前任务判断，拒绝强制迁移。核实前无姓名传递，确认后步行穿过同街，保留原人物 ID、经历与家庭，清空工作安排，双方记忆和店志记录团聚。单次交互的移动时间按相邻店短步行抽象。访客不参与迁移。

g.street 为可序列化的世界内账册，记录挂单、邀请、团聚、当日赠送计数、屏蔽、举报、街灯投入。世界加锁、客户端重试去重和出错回滚由上层事务负责。无账号跨服、私聊、开放用户投稿或外部审核服务。举报只进入本地待处理列表，需运维处理。正式运营前应接入真实的适龄权限、举报工单、数据留存与审核流程。玩家角色年龄不用于推断真实年龄。经济数值、线索规则及工程成本均为原型参数。
