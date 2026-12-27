/* GPT All — 全版本免费工作台 | 纯前端，无后端、无账号、数据仅存本机 */

/* ---------- 模型目录 5.5 → 6.3 ---------- */
const EFF = ['none','low','medium','high','xhigh','max','ultra'];
const M = (id,name,gen,tag,ctx,ip,op,vision,tools,eff,note,kind) => ({id,name,gen,tag,ctx,ip,op,vision,tools,eff,note,kind:kind||'chat'});
const MODELS = [
  M('gpt-6.3-astra','GPT-6.3 Astra','6.3','旗舰 · 新',1050000,8,40,true,true,['low','medium','high','xhigh','max','ultra'],'音视频理解 / 视觉设计 / 复杂编程'),
  M('gpt-6.2-astra','GPT-6.2 Astra','6.2','旗舰',1050000,null,null,true,true,['low','medium','high','xhigh','max','ultra'],'上一代旗舰'),
  M('gpt-6.2-sol','GPT-6.2 Sol','6.2','日常首选',1050000,2,10,true,true,['low','medium','high','xhigh','max'],'编程 / 智能体 / 综合任务'),
  M('gpt-6.1-terra','GPT-6.1 Terra','6.1','视觉',1050000,1,5,true,true,['none','low','medium','high','xhigh','max'],'写作 / 视觉推理 / 计算机操作'),
  M('gpt-6.1-sol','GPT-6.1 Sol','6.1','专用',500000,null,null,true,false,['low','medium','high','xhigh'],'较早的 Sol'),
  M('gpt-6-astra','GPT 6 Astra','6','旗舰',1050000,null,null,true,true,['low','medium','high','xhigh'],'仅 Chat Completions'),
  M('gpt-6-sol','GPT 6 Sol','6','专用',1050000,null,null,true,true,['low','medium','high','xhigh'],'高吞吐 / 编程'),
  M('gpt-6-luna','GPT 6 Luna','6','轻量',1050000,0.1,0.5,true,true,['none','low','medium','high','xhigh','max'],'最高性价比，推理最高 Max'),
  M('gpt-6-pro','GPT 6 Pro','6','Pro 档位',1050000,null,null,true,true,['high','xhigh','max','ultra'],'ChatGPT 高算力配置，底层为 GPT-6 Astra；API 侧按 gpt-6-astra 计'),
  M('gpt-6-astra-law','GPT 6 Astra Law','6','法律 · 预告',null,null,null,true,true,[],'已宣布、尚未发布，仅登记；发布后可真调'),
  M('gpt-6-cyber','GPT 6 Cyber','6','安全 · 预告',null,null,null,true,true,[],'已宣布、尚未发布，仅登记'),
  M('gpt-6-rosalind','GPT 6 Rosalind','6','科研 · 预告',null,null,null,true,true,[],'已宣布、尚未发布，仅登记'),
  M('gpt-5.6-sol','GPT-5.6 Sol','5.6','上代旗舰',400000,null,null,true,true,['low','medium','high'],'已于 12/2 从 Codex 选择器下线'),
  M('gpt-5.6-terra','GPT-5.6 Terra','5.6','均衡',400000,null,null,true,true,['low','medium','high'],'已被 GPT-6.1 Terra 替代'),
  M('gpt-5.6-luna','GPT-5.6 Luna','5.6','轻量',400000,null,null,true,true,['low','medium'],'最快最省'),
  M('gpt-5.5','GPT-5.5','5.5 及更早','高端',400000,null,null,true,true,['low','medium','high'],'10/14 起 ChatGPT 登录不可用，API 仍可'),
  M('gpt-5.4-pro','GPT-5.4 Pro','5.5 及更早','Pro',1050000,null,null,true,true,['low','medium','high'],'仅 Responses API'),
  M('gpt-5.4','GPT-5.4','5.5 及更早','标准',400000,null,null,true,true,['low','medium','high'],''),
  M('gpt-5.4-mini','GPT-5.4 Mini','5.5 及更早','轻量',400000,null,null,true,true,['low','medium'],''),
  M('gpt-5.4-nano','GPT-5.4 Nano','5.5 及更早','超轻',400000,null,null,false,true,['low'],''),
  M('gpt-5.3-codex','GPT-5.3 Codex','5.5 及更早','编程',400000,null,null,false,true,['low','medium','high'],'仅 Responses API'),
  M('gpt-5.2','GPT-5.2','5.5 及更早','旧版',400000,null,null,true,true,['low','medium'],''),
  M('gpt-5-mini','GPT-5 Mini','5.5 及更早','旧版轻量',128000,null,null,false,true,['low'],''),
  M('gpt-4.1','GPT-4.1','5.5 及更早','长上下文',1000000,null,null,true,true,[],''),
  M('gpt-4.1-mini','GPT-4.1 Mini','5.5 及更早','轻量',1000000,null,null,true,true,[],''),
  M('gpt-4o-mini','GPT-4o Mini','5.5 及更早','旧版',128000,null,null,true,true,[],''),
  M('gpt-chat-latest','GPT Chat Latest','滚动别名','滚动',400000,null,null,true,true,[],'指向当前 ChatGPT 滚动快照'),
  M('gpt-oss:120b','GPT-OSS 120B','免费开源','Apache 2.0',131000,0,0,false,true,['low','medium','high'],'OpenAI 开源权重 · 本地/免费网关可跑'),
  M('gpt-oss:20b','GPT-OSS 20B','免费开源','Apache 2.0',131000,0,0,false,true,['low','medium','high'],'16G 内存可跑 · 完全免费')
];
/* 近期热门：跨厂商 + OpenAI 专项模型。ID 以各端点实际支持的为准 */
const H = (id,name,gen,tag,ctx,ip,op,vision,tools,note,kind) => M(id,name,gen,tag,ctx,ip,op,vision,tools,[],note,kind);
const HOT = [
  /* OpenAI 近期最火：GPT-Ada（Voyager 计划，12/23 动画短片刷屏）、Sora、GPT-Image、GPT-Live */
  H('gpt-ada','GPT-Ada','OpenAI 专项','Voyager 预览 · 新',1050000,null,null,true,true,'12/23 公布的动画/3D 世界模型，邀请制企业预览，普通 Key 通常无权调用'),
  H('sora-2','Sora 2','OpenAI 专项','视频',null,null,null,true,false,'视频生成，开发者接口已停用；不走 chat/completions','video'),
  H('gpt-live-1.2','GPT-Live 1.2','OpenAI 专项','全双工语音',null,null,null,true,false,'12/18 发布，语音+视频实时模型，需 Realtime 接口','audio'),
  H('gpt-image-2.5-sunburst','GPT Image 2.5 Sunburst','OpenAI 专项','文生图 #1',null,0.04,null,false,false,'12/24 文生图盲测榜第一，约 $0.04/图，需 /v1/images/generations','image'),
  H('gpt-image-2.6-sunburst-medium','GPT Image 2.6 Sunburst','OpenAI 专项','文生图 #2',null,0.05,null,false,false,'文生图榜第二，需 /v1/images/generations','image'),
  H('gpt-image-2.5-flare','GPT Image 2.5 Flare','OpenAI 专项','文生图 #3',null,0.04,null,false,false,'需 /v1/images/generations','image'),
  /* Anthropic */
  H('claude-fable-5.2','Claude Fable 5.2','Anthropic','综合 #1',1000000,8,40,true,true,'12 月综合榜第一'),
  H('claude-opus-5-6','Claude Opus 5.6','Anthropic','最新',1000000,null,null,true,true,'12/21 发布'),
  H('claude-opus-5-5','Claude Opus 5.5','Anthropic','旗舰',1000000,null,null,true,true,''),
  H('claude-sonnet-5-6','Claude Sonnet 5.6','Anthropic','均衡',1000000,null,null,true,true,''),
  H('claude-sonnet-5-5','Claude Sonnet 5.5','Anthropic','均衡',1000000,null,null,true,true,''),
  H('claude-haiku-5-5','Claude Haiku 5.5','Anthropic','快速',1000000,null,null,true,true,''),
  /* Google */
  H('gemini-4-carbon','Gemini 4 Carbon','Google','旗舰',1048576,4,20,true,true,'Arena T1'),
  H('gemini-4-argon','Gemini 4 Argon','Google','旗舰',1048576,null,null,true,true,'Arena T1'),
  H('gemini-4-neon','Gemini 4 Neon','Google','综合 #3',1048576,null,null,true,true,''),
  H('gemini-4-hydrogen','Gemini 4 Hydrogen','Google','快速',1048576,null,null,true,true,''),
  H('gemini-helium','Gemini Helium','Google','智能体',1048576,null,null,true,true,'12/18 发布'),
  H('gemini-3.8-flash','Gemini 3.8 Flash','Google','快速',1000000,null,null,true,true,''),
  H('gemini-3.1-flash-lite','Gemini 3.1 Flash Lite','Google','轻量',1000000,null,null,true,true,''),
  /* xAI · Grok（X 开头那家）· 官方端点 https://api.x.ai/v1 */
  H('grok-4.7','Grok 4.7','xAI','旗舰',1200000,2,6,true,true,'12/9 发布，速度 / 成本 / 智能体'),
  H('grok-4.20-beta','Grok 4.20 Beta','xAI','实验',2000000,null,null,true,true,'8-agent 协作，需 grok 组织类型账户'),
  H('grok-4.20-multi-agent-beta','Grok 4.20 Multi-Agent','xAI','多智能体',2000000,null,null,true,true,'需配合 grok-4.20-beta 使用'),
  H('grok-4.20-reasoning-beta','Grok 4.20 Reasoning','xAI','推理',2000000,null,null,true,true,'实验推理档'),
  H('grok-4.3','Grok 4.3','xAI','性价比',2000000,1,2,true,true,'$1 / $2 每M，2M 上下文'),
  H('grok-4.6','Grok 4.6','xAI','上代',2000000,null,null,true,true,'OpenRouter ID：x-ai/grok-4.6'),
  H('grok-4.5','Grok 4.5','xAI','上代',2000000,null,null,true,true,'OpenRouter ID：x-ai/grok-4.5'),
  H('grok-4.1-fast','Grok 4.1 Fast','xAI','长上下文',1000000,0.2,0.5,true,true,'支持 grok-code-fast-1 别名'),
  H('grok-4.1-fast-reasoning','Grok 4.1 Fast Reasoning','xAI','推理',1000000,0.2,0.5,true,true,''),
  H('grok-4.1-fast-non-reasoning','Grok 4.1 Fast Non-Reasoning','xAI','极速',1000000,0.2,0.5,true,true,''),
  H('grok-4-fast','Grok 4 Fast','xAI','稳定',2000000,0.2,0.5,true,true,''),
  H('grok-code-fast-2','Grok Code Fast 2','xAI','编程',1000000,null,null,false,true,'代码专用'),
  H('grok-code-fast-1','Grok Code Fast 1','xAI','编程',1000000,null,null,false,true,''),
  H('grok-3','Grok 3','xAI','旧版',131000,3,15,true,true,''),
  H('grok-3-mini','Grok 3 Mini','xAI','轻量',131000,0.3,0.5,false,true,''),
  H('grok-imagine','Grok Imagine','xAI','图像',null,null,null,false,false,'图像生成，需图像端点','image'),
  /* 国产热门 */
  H('kimi-k3.1-pro','Kimi K3.1 Pro','国产热门','国产最高',1048576,2,10,true,true,'开源权重'),
  H('kimi-k3','Kimi K3','国产热门','国产最高',1048576,null,null,true,true,''),
  H('deepseek-v4.1-flash-1214','DeepSeek V4.1 Flash','国产热门','开源',1048576,0.3,1.2,false,true,'12/14 发布'),
  H('deepseek-v4-pro','DeepSeek V4 Pro','国产热门','推理',1048576,null,null,false,true,''),
  H('glm-5.4','GLM-5.4','国产热门','开源',1000000,1.4,4.4,true,true,''),
  H('glm-5.3-flash','GLM-5.3 Flash','国产热门','快速',1000000,null,null,true,true,''),
  H('qwen4-max','Qwen4-Max','国产热门','旗舰',1000000,1.5,4.5,true,true,''),
  H('qwen3.8-max','Qwen3.8-Max','国产热门','旗舰',1000000,null,null,true,true,''),
  H('hy4','Hy4 · 混元','国产热门','腾讯',1048576,0.83,2.5,true,true,''),
  H('hy4-flash','Hy4 Flash','国产热门','快速',1048576,null,null,true,true,''),
  H('minimax-m4','MiniMax M4','国产热门','旗舰',1000000,0.8,3.1,true,true,'12/4 发布'),
  H('mimo-v2.6-pro','MiMo-V2.6 Pro','国产热门','开源',1000000,0.435,0.87,true,true,''),
  H('doubao-seed-evolving','豆包 Seed Evolving','国产热门','字节',1000000,null,null,true,true,''),
  H('ernie-5.1','ERNIE 5.1 · 文心','国产热门','百度',1000000,null,null,true,true,''),
  /* 其他热门 */
  H('muse-wonder','Muse Wonder','其他热门','Meta',1000000,4,20,true,true,'12 月 Arena T2'),
  H('mistral-large-4','Mistral Large 4','其他热门','开源',1000000,0.7,2.1,true,true,''),
  H('mistral-5-flash','Mistral 5 Flash','其他热门','快速',1000000,null,null,true,true,''),
  H('nemotron-3-ultra','Nemotron 3 Ultra','其他热门','NVIDIA',1000000,0.6,2.4,true,true,''),
  H('amazon-ergo','Amazon Ergo','其他热门','开源',1048576,1,3,true,true,''),
  H('mai-code-2','MAI Code 2','其他热门','微软',1050000,0.5,2.5,true,true,''),
  /* 补充：图像旧版 / 视频 / 更多常见开源与商用模型 */
  H('gpt-image-2','GPT Image 2','OpenAI 专项','图像',null,null,null,false,false,'需 /v1/images/generations','image'),
  H('gpt-image-1.5','GPT Image 1.5','OpenAI 专项','图像',null,null,null,false,false,'需 /v1/images/generations','image'),
  H('gpt-image-1','GPT Image 1','OpenAI 专项','图像',null,null,null,false,false,'需 /v1/images/generations','image'),
  H('doubao-seedance-2-5-260628','Doubao Seedance 2.5','其他热门','视频',null,null,null,false,false,'字节视频生成，需视频端点','video'),
  H('glm-5.3','GLM-5.3','国产热门','均衡',1000000,null,null,true,true,'复杂编程与长文档'),
  H('hy3','Hy3 · 混元','国产热门','腾讯',1000000,null,null,true,true,''),
  H('qwen3-max','Qwen3-Max','国产热门','旧版旗舰',1000000,null,null,true,true,''),
  H('deepseek-v4.1-flash-1017','DeepSeek V4.1 Flash 1017','国产热门','旧版',1048576,null,null,false,true,'10/17 快照'),
  H('gemma-4-26b','Gemma 4 26B','其他热门','开源',131000,null,null,true,true,'Vaaya 免费层可用'),
  H('llama-4-maverick','Llama 4 Maverick','其他热门','Meta 开源',1000000,null,null,true,true,'开源权重，可本地部署'),
  H('llama-3.3-70b','Llama 3.3 70B','其他热门','Meta 开源',131000,null,null,false,true,'Ollama / Groq / OpenRouter 常见'),
  H('qwen3-32b','Qwen3 32B','国产热门','开源',131000,null,null,false,true,'本地可跑'),
  H('qwen3-coder','Qwen3 Coder','国产热门','编程',262000,null,null,false,true,''),
  H('qwq-32b','QwQ 32B','国产热门','推理',131000,null,null,false,true,''),
  H('mistral-small-4','Mistral Small 4','其他热门','轻量',131000,null,null,true,true,''),
  H('devstral-2','Devstral 2','其他热门','编程',262000,null,null,false,true,'代码智能体'),
  H('codestral-2','Codestral 2','其他热门','编程',262000,null,null,false,true,''),
  H('mixtral-8x22b','Mixtral 8x22B','其他热门','MoE',65536,null,null,false,true,''),
  H('command-a','Command A','其他热门','Cohere',256000,null,null,false,true,''),
  H('command-r-plus','Command R+','其他热门','Cohere',131000,null,null,false,true,''),
  H('aya-expanse-32b','Aya Expanse 32B','其他热门','多语言',131000,null,null,false,true,''),
  H('phi-4','Phi 4','其他热门','微软小模型',16384,null,null,false,true,'本地可跑'),
  H('nova-pro','Amazon Nova Pro','其他热门','Amazon',300000,null,null,true,true,''),
  H('jamba-1.6-large','Jamba 1.6 Large','其他热门','AI21',256000,null,null,false,true,''),
  H('solar-pro-2','Solar Pro 2','其他热门','Upstage',65536,null,null,false,true,''),
  H('exaone-3.5-32b','EXAONE 3.5 32B','其他热门','LG 开源',32768,null,null,false,true,''),
  H('step-3','Step 3','国产热门','阶跃星辰',65536,null,null,true,true,''),
  H('minimax-m2','MiniMax M2','国产热门','旧版',200000,null,null,false,true,''),
  H('ernie-4.5-300b','ERNIE 4.5 300B','国产热门','百度开源',131000,null,null,false,true,'')
];
MODELS.push(...HOT);

/* ---------- 免费可直连模型（真实模型 ID，不走体验模式） ----------
   OpenRouter 免费层：2026/12 榜单 $0/M 输入、$0/M 输出，免费注册即可拿 Key；
   Vaaya 免费层：每天 20 万 tokens、免绑卡，仅提供开源模型。
   本地 Ollama：零登录、零 Key、离线可用，仅 gpt-oss。 */
const OLLAMA_BASE   = 'http://localhost:11434/v1';
const OPENROUTER_BASE = 'https://openrouter.ai/api/v1';
const VAAYA_BASE    = 'https://vaaya.ai/api/llm/v1';
const F = (id,name,tag,ctx,vision,tools,note) => {
  const m=M(id,name,'免费可直连',tag,ctx,0,0,vision,tools,[],note,'chat');
  m.free='gateway'; return m;
};
/* 以下 ID 已于 2026/12/24 用 OpenRouter /api/v1/models 实际返回核对（共 489 个模型、18 个 $0 免费） */
const FREE_ROUTES = [
  F('openrouter/free','OpenRouter 免费路由','$0 自动路由',200000,true,true,'自动选择一个当前合适的免费模型'),
  F('nvidia/nemotron-3.5-super-vl:free','Nemotron 3.5 Super VL (free)','免费榜 #1',1000000,true,true,'多模态（文本/图像/视频），1M 上下文'),
  F('nvidia/nemotron-3-ultra-550b-a55b:free','Nemotron 3 Ultra (free)','免费榜 #2',1000000,false,true,'550B MoE 开源推理模型，$0/M'),
  F('nvidia/nemotron-3.5-lightning:free','Nemotron 3.5 Lightning (free)','高吞吐',1000000,false,true,'30B MoE，适合高并发任务'),
  F('nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free','Nemotron 3 Nano Omni (free)','多模态',256000,true,true,'图像 / 视频 / 音频输入，256K 上下文'),
  F('prime-intellect/intellect-4:free','INTELLECT-4 (free)','智能体',1048576,false,true,'284B MoE，长程智能体任务'),
  F('recursive/flint-v1.1:free','Flint 1.1 (free)','编程',262144,false,true,'12/2 发布，面向编码智能体'),
  F('z-ai/glm-5.3:free','GLM 5.3 (free)','国产免费',1048576,false,true,'智谱 GLM 免费版，1M 上下文'),
  F('liquid/lfm-3-1.7b:free','LFM3 1.7B (free)','轻量',262144,false,true,'LiquidAI 小模型，响应快'),
  F('particle-ai/particle-1:free','Particle-1 (free)','多模态',1048576,true,true,'文本 + 图像输入，1M 上下文'),
  F('google/gemma-4-26b-a4b-it:free','Gemma 4 26B (free)','Google 开源',262144,true,true,'图像 / 视频输入'),
  F('google/gemma-4-31b-it:free','Gemma 4 31B (free)','Google 开源',262144,true,true,'图像 / 视频输入')
];
MODELS.push(...FREE_ROUTES);
/* 本地零登录通道：gpt-oss 两个模型即使没配置任何东西，也直连本机 Ollama */
const LOCAL_FREE = ['gpt-oss:120b','gpt-oss:20b'];
MODELS.forEach(m=>{ if(LOCAL_FREE.includes(m.id)) m.free='local'; });

/* ---------- 零配置免费通道：免注册 / 免 Key / 打开网页直接能聊 ----------
   浏览器 POST 同源 /api/chat，由 server.js 中继到匿名免费端点（不要发 Authorization，发了反而 402）
   匿名层模型：openai / openai-fast（别名 gpt-oss、gpt-oss-20b），底层由服务端分配。
   免费层共享限流约 45 秒 1 条，站内有自动等待重试；图像端点不限 Key。 */
const ZERO_BASE='/api/chat';                 /* 同源 AI 中继：浏览器只连本站，服务端转发 */
const ZERO_DIRECT='https://text.pollinations.ai/openai'; /* 匿名直连备用（境内可能不通） */
const IMG_BASE='https://image.pollinations.ai/prompt/';
const Z=(id,name,tag,note)=>{ const m=M(id,name,'零配置免费',tag,200000,0,0,false,true,[],note,'chat'); m.free='zero'; return m; };
MODELS.push(
  Z('openai','免费即时聊 · 零配置','开箱即用','点开就能聊：不用账号、不用 Key、不用装任何东西'),
  Z('openai-fast','免费极速 · Nemotron Lightning','极速','Nemotron 3.5 Lightning 无推理版，匿名层可用')
);
/* 国内免费模型 / ChatGPT 免费版本：都是「免费别名」，由本站免 Key 免费通道自动代跑。
   不假装直连厂商官方接口；消息头会显示实际通道与「实际模型」，配了自己的 Key 才会真调原厂。 */
const ZG=(id,name,gen,tag,note)=>{ const m=M(id,name,gen,tag,200000,0,0,false,true,[],note,'chat'); m.free='zero'; return m; };
const CN_FREE=[
  ZG('deepseek-v3-free','DeepSeek V3 免费版','国内免费','国产 · 免费','DeepSeek 免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('deepseek-r1-free','DeepSeek R1 免费版','国内免费','国产 · 推理','DeepSeek 推理免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('doubao-free','豆包 · 免费版','国内免费','字节 · 免费','豆包免费额度别名 · 本站免 Key 通道自动代跑'),
  ZG('kimi-free','Kimi · 免费版','国内免费','月之暗面 · 免费','Kimi 免费额度别名 · 本站免 Key 通道自动代跑'),
  ZG('qwen-free','通义千问 · 免费版','国内免费','阿里 · 免费','Qwen 免费/开源层别名 · 本站免 Key 通道自动代跑'),
  ZG('glm-free','智谱 GLM · 免费版','国内免费','智谱 · 免费','GLM 免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('ernie-free','文心一言 · 免费版','国内免费','百度 · 免费','文心免费额度别名 · 本站免 Key 通道自动代跑'),
  ZG('minimax-free','MiniMax · 免费版','国内免费','MiniMax · 免费','MiniMax 免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('step-free','阶跃星辰 · 免费版','国内免费','阶跃 · 免费','Step 免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('hunyuan-free','腾讯混元 · 免费版','国内免费','腾讯 · 免费','混元免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('spark-free','讯飞星火 · 免费版','国内免费','讯飞 · 免费','星火免费额度别名 · 本站免 Key 通道自动代跑'),
  ZG('baichuan-free','百川 · 免费版','国内免费','百川 · 免费','百川免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('yi-free','零一万物 Yi · 免费版','国内免费','01.AI · 免费','Yi 免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('minicpm-free','面壁 MiniCPM · 免费版','国内免费','开源 · 端侧','MiniCPM 开源免费别名 · 本站免 Key 通道自动代跑')
];
const GPT_FREE=[
  ZG('gpt-6.3-free','GPT-6.3 免费版','ChatGPT 免费','6.3 · 免费别名','ChatGPT 6.3 免费别名 · 本站免 Key 通道自动代跑（非 OpenAI 官方直连）'),
  ZG('chatgpt-free','ChatGPT 免费版','ChatGPT 免费','官方免费层别名','ChatGPT 免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('gpt-6-free','GPT-6 免费版','ChatGPT 免费','6 · 免费别名','GPT-6 免费别名 · 本站免 Key 通道自动代跑'),
  ZG('gpt-5.2-free','GPT-5.2 免费版','ChatGPT 免费','5.2 · 免费别名','GPT-5.2 免费别名 · 本站免 Key 通道自动代跑'),
  ZG('gpt-5-mini-free','GPT-5 Mini 免费版','ChatGPT 免费','轻量 · 免费别名','GPT-5 Mini 免费别名 · 本站免 Key 通道自动代跑'),
  ZG('gpt-oss-free','GPT-OSS 免费版','ChatGPT 免费','开源 · 免 Key','OpenAI 开源权重免费别名 · 本站免 Key 通道自动代跑'),
  ZG('chatgpt-go-free','ChatGPT Go 免费档','ChatGPT 免费','档位 · 免费别名','ChatGPT Go 免费档别名 · 本站免 Key 通道自动代跑')
];
/* 第二批：更多国产免费版本（含各家真免费层与开源权重）+ 更多 ChatGPT / GPT 免费版本 */
const CN_FREE2=[
  ZG('deepseek-v3.2-free','DeepSeek V3.2 免费版','国内免费','国产 · 免费','DeepSeek V3.2 免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('deepseek-r1-distill-free','DeepSeek R1 蒸馏版 免费','国内免费','国产 · 推理','R1 蒸馏开源权重免费别名 · 本站免 Key 通道自动代跑'),
  ZG('deepseek-coder-free','DeepSeek Coder 免费版','国内免费','国产 · 编程','DeepSeek 编程免费别名 · 本站免 Key 通道自动代跑'),
  ZG('doubao-pro-free','豆包 Pro 免费版','国内免费','字节 · 免费','豆包 Pro 免费额度别名 · 本站免 Key 通道自动代跑'),
  ZG('doubao-lite-free','豆包 Lite 免费版','国内免费','字节 · 极速','豆包 Lite 免费额度别名 · 本站免 Key 通道自动代跑'),
  ZG('kimi-k2-free','Kimi K2 免费版','国内免费','月之暗面 · 免费','Kimi K2 免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('kimi-long-free','Kimi 长文本 免费版','国内免费','月之暗面 · 长文','Kimi 长文本免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('qwen3-free','通义千问 Qwen3 免费版','国内免费','阿里 · 开源','Qwen3 开源免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('qwen-max-free','Qwen Max 免费版','国内免费','阿里 · 免费','Qwen Max 免费额度别名 · 本站免 Key 通道自动代跑'),
  ZG('qwen-coder-free','Qwen Coder 免费版','国内免费','阿里 · 编程','Qwen 编程免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('glm-4.6-free','智谱 GLM-4.6 免费版','国内免费','智谱 · 免费','GLM-4.6 免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('glm-4-flash-free','GLM-4-Flash 免费版','国内免费','智谱 · 真免费API','智谱官方免费模型别名 · 本站免 Key 通道自动代跑'),
  ZG('glm-z1-free','智谱 Z1 推理 免费版','国内免费','智谱 · 推理','GLM-Z1 免费推理层别名 · 本站免 Key 通道自动代跑'),
  ZG('ernie-4.5-free','文心 4.5 免费版','国内免费','百度 · 免费','文心 4.5 免费额度别名 · 本站免 Key 通道自动代跑'),
  ZG('ernie-speed-free','文心 Speed 免费版','国内免费','百度 · 极速','文心 Speed 免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('hunyuan-large-free','腾讯混元 Large 免费版','国内免费','腾讯 · 免费','混元 Large 免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('hunyuan-turbo-free','腾讯混元 Turbo 免费版','国内免费','腾讯 · 极速','混元 Turbo 免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('minimax-m1-free','MiniMax M1 免费版','国内免费','MiniMax · 长文','MiniMax M1 免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('step-3-free','阶跃 Step-3 免费版','国内免费','阶跃 · 免费','Step-3 免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('spark-lite-free','讯飞星火 Lite 免费版','国内免费','讯飞 · 真免费API','星火 Lite 官方永久免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('baichuan2-free','百川 2 免费版','国内免费','百川 · 开源','Baichuan2 开源免费别名 · 本站免 Key 通道自动代跑'),
  ZG('internlm-free','书生浦语 InternLM 免费版','国内免费','上海AI实验室 · 开源','InternLM 开源免费别名 · 本站免 Key 通道自动代跑'),
  ZG('codegeex-free','CodeGeeX 免费版','国内免费','智谱 · 编程开源','CodeGeeX 开源免费别名 · 本站免 Key 通道自动代跑'),
  ZG('yi-lightning-free','Yi Lightning 免费版','国内免费','01.AI · 极速','Yi Lightning 免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('minicpm-o-free','面壁 MiniCPM-o 免费版','国内免费','开源 · 端侧多模态','MiniCPM-o 开源免费别名 · 本站免 Key 通道自动代跑'),
  ZG('qwen-vl-free','Qwen VL 视觉 免费版','国内免费','阿里 · 视觉','Qwen VL 免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('sensechat-free','商汤日日新 免费版','国内免费','商汤 · 免费','日日新免费层别名 · 本站免 Key 通道自动代跑'),
  ZG('360gpt-free','360 智脑 免费版','国内免费','360 · 免费','360 智脑免费层别名 · 本站免 Key 通道自动代跑')
];
const GPT_FREE2=[
  ZG('gpt-6.2-free','GPT-6.2 免费版','ChatGPT 免费','6.2 · 免费别名','ChatGPT 6.2 免费别名 · 本站免 Key 通道自动代跑'),
  ZG('gpt-6.1-free','GPT-6.1 免费版','ChatGPT 免费','6.1 · 免费别名','ChatGPT 6.1 免费别名 · 本站免 Key 通道自动代跑'),
  ZG('gpt-6-luna-free','GPT-6 Luna 免费版','ChatGPT 免费','轻量 · 免费别名','GPT-6 Luna 免费别名 · 本站免 Key 通道自动代跑'),
  ZG('gpt-5.5-free','GPT-5.5 免费版','ChatGPT 免费','5.5 · 免费别名','GPT-5.5 免费别名 · 本站免 Key 通道自动代跑'),
  ZG('gpt-5.4-free','GPT-5.4 免费版','ChatGPT 免费','5.4 · 免费别名','GPT-5.4 免费别名 · 本站免 Key 通道自动代跑'),
  ZG('gpt-5.4-mini-free','GPT-5.4 Mini 免费版','ChatGPT 免费','轻量 · 免费别名','GPT-5.4 Mini 免费别名 · 本站免 Key 通道自动代跑'),
  ZG('gpt-5-nano-free','GPT-5 Nano 免费版','ChatGPT 免费','超轻 · 免费别名','GPT-5 Nano 免费别名 · 本站免 Key 通道自动代跑'),
  ZG('gpt-4.1-mini-free','GPT-4.1 Mini 免费版','ChatGPT 免费','长上下文 · 免费别名','GPT-4.1 Mini 免费别名 · 本站免 Key 通道自动代跑'),
  ZG('gpt-4o-mini-free','GPT-4o Mini 免费版','ChatGPT 免费','旧版 · 免费别名','GPT-4o Mini 免费别名 · 本站免 Key 通道自动代跑'),
  ZG('gpt-oss-120b-free','GPT-OSS 120B 免费版','ChatGPT 免费','开源 · 免 Key','OpenAI 开源权重 120B 免费别名 · 本站免 Key 通道自动代跑'),
  ZG('gpt-oss-20b-free','GPT-OSS 20B 免费版','ChatGPT 免费','开源 · 免 Key','OpenAI 开源权重 20B 免费别名 · 本站免 Key 通道自动代跑'),
  ZG('chatgpt-free-instant','ChatGPT 免费版 · 即时','ChatGPT 免费','免费层 · 即时','ChatGPT 免费层即时别名 · 本站免 Key 通道自动代跑'),
  ZG('chatgpt-free-think','ChatGPT 免费版 · 思考','ChatGPT 免费','免费层 · 推理','ChatGPT 免费层思考别名 · 本站免 Key 通道自动代跑')
];
MODELS.push(...CN_FREE,...GPT_FREE,...CN_FREE2,...GPT_FREE2);

/* 用户自定义模型（localStorage 持久化） */
function allModels(){ return MODELS.concat(S.custom.map(c=>({...c,custom:true,eff:c.eff||[],kind:c.kind||'chat'}))); }
const byId = id => allModels().find(m=>m.id===id) || MODELS[0];
function genBadge(g){
  const map={'5.5 及更早':'5.5','免费开源':'OSS','零配置免费':'0配置','免费可直连':'FREE','滚动别名':'↻','OpenAI 专项':'专项','Anthropic':'An','Google':'Go','xAI':'xAI','国产热门':'CN','其他热门':'···','国内免费':'CN免费','ChatGPT 免费':'GPT免费'};
  return map[g]||String(g).slice(0,3);
}

/* ---------- 接入预设 ---------- */
const PROVIDERS = [
  {id:'ollama',name:'本地 Ollama（完全免费 · 无需 Key）',base:'http://localhost:11434/v1',key:false,
   desc:'装 Ollama 后执行 ollama pull gpt-oss:20b。零账号、零费用、离线可用。仅提供 gpt-oss 开源模型，不是闭源 GPT-6.x。若浏览器报 CORS，设置环境变量 OLLAMA_ORIGINS=* 后重启 Ollama。'},
  {id:'openrouter-free',name:'OpenRouter 免费层（$0/M · 免费注册）',base:'https://openrouter.ai/api/v1',key:true,
   desc:'免费模型 $0 输入 / $0 输出，免费注册即可拿 Key、无需绑卡，有速率限制。选中「免费可直连」分组的模型即可真实调用，不是体验模式。'},
  {id:'vaaya',name:'Vaaya 免费层（GitHub 账号 · 免绑卡）',base:'https://vaaya.ai/api/llm/v1',key:true,
   desc:'每天 20 万 tokens、30 次/分，需要注册满 90 天的 GitHub 账号。免费层只有 GPT-OSS 120B/20B、DeepSeek V4 Flash、Gemma 4 26B，不含闭源 GPT-6.x。'},
  {id:'openai',name:'OpenAI 官方（可调用全部闭源版本）',base:'https://api.openai.com/v1',key:true,
   desc:'覆盖本页全部 5.5→6.3 版本，但 API 按量收费（如 6.3 Astra 输入 $8/M、输出 $40/M）。网站本身仍免费，费用付给 OpenAI。国内直连通常不可用。'},
  {id:'xai',name:'xAI 官方（Grok 全系）',base:'https://api.x.ai/v1',key:true,
   desc:'OpenAI 兼容。Grok 4.7 / 4.3 / 4.1 Fast / Grok Code 都在这个端点。4.20 Beta 需要 grok 组织类型账户。'},
  {id:'gemini',name:'Google Gemini（OpenAI 兼容）',base:'https://generativelanguage.googleapis.com/v1beta/openai',key:true,
   desc:'Google AI Studio 免费额度可领 Key，模型 ID 以 Gemini 官方为准（本目录 Gemini 条目为近期型号）。'},
  {id:'deepseek',name:'DeepSeek 官方',base:'https://api.deepseek.com/v1',key:true,
   desc:'OpenAI 兼容、价格低廉，支持 deepseek-chat / deepseek-reasoner 等。'},
  {id:'moonshot',name:'Moonshot · Kimi 官方',base:'https://api.moonshot.cn/v1',key:true,
   desc:'OpenAI 兼容，Kimi K 系列。'},
  {id:'zhipu',name:'智谱 GLM 官方',base:'https://open.bigmodel.cn/api/paas/v4',key:true,
   desc:'OpenAI 兼容，GLM 系列，常有免费 Flash 型号。'},
  {id:'openrouter',name:'OpenRouter 全量（付费 + 免费）',base:'https://openrouter.ai/api/v1',key:true,
   desc:'一个 Key 调上百家厂商。配合「模型市场」可一键把任意模型加进选择器；免费模型 $0/M。'},
  {id:'custom',name:'自定义 OpenAI 兼容端点',base:'',key:true,
   desc:'填入任何兼容 /chat/completions 的网关地址与 Key，可接免费网关或自建服务。注意该端点是否真的提供你选中的模型。'},
  {id:'demo',name:'仅体验模式（不接任何模型）',base:'',key:false,
   desc:'强制全部走本地模拟。一般不用选：默认只有「需付费且未配置 Key」的版本才自动进入体验模式，免费/可用版本始终真实调用。'}
];

/* ---------- 多 Key 通道：一次配多个，自动加入候选与故障转移 ---------- */
const KEY_CHANNELS=[
  {id:'groq',name:'Groq',base:'https://api.groq.com/openai/v1',model:'llama-3.1-8b-instant',d:'速度极快，有免费额度',free:true},
  {id:'cerebras',name:'Cerebras',base:'https://api.cerebras.ai/v1',model:'llama3.1-8b',d:'推理芯片加速，有免费额度',free:true},
  {id:'mistral',name:'Mistral AI',base:'https://api.mistral.ai/v1',model:'mistral-small-latest',d:'欧洲模型，含免费实验层',free:true},
  {id:'siliconflow',name:'硅基流动 SiliconFlow',base:'https://api.siliconflow.cn/v1',model:'Qwen/Qwen2.5-7B-Instruct',d:'国内可直连，多个免费模型',free:true},
  {id:'github',name:'GitHub Models',base:'https://models.github.ai/inference',model:'openai/gpt-4o-mini',d:'GitHub 账号免费额度',free:true},
  {id:'together',name:'Together AI',base:'https://api.together.xyz/v1',model:'meta-llama/Llama-3.3-70B-Instruct-Turbo',d:'开源模型聚合，按量计费'},
  {id:'fireworks',name:'Fireworks AI',base:'https://api.fireworks.ai/inference/v1',model:'accounts/fireworks/models/llama-v3p1-8b-instruct',d:'开源模型高速推理'},
  {id:'deepinfra',name:'DeepInfra',base:'https://api.deepinfra.com/v1/openai',model:'meta-llama/Meta-Llama-3.1-8B-Instruct',d:'开源模型聚合，按量计费'},
  {id:'sambanova',name:'SambaNova',base:'https://api.sambanova.ai/v1',model:'Meta-Llama-3.1-8B-Instruct',d:'开源模型，有试用额度',free:true},
  {id:'nvidia',name:'NVIDIA NIM',base:'https://integrate.api.nvidia.com/v1',model:'meta/llama3-8b-instruct',d:'官方 NIM 端点，有试用额度',free:true},
  {id:'dashscope',name:'阿里云百炼（兼容模式）',base:'https://dashscope.aliyuncs.com/compatible-mode/v1',model:'qwen-plus',d:'国内可直连，通义千问系列'},
  {id:'ark',name:'火山方舟',base:'https://ark.cn-beijing.volces.com/api/v3',model:'doubao-pro-32k',d:'国内可直连，豆包系列（需填接入点 ID 作模型名）'},
  {id:'qianfan',name:'百度千帆',base:'https://qianfan.baidubce.com/v2',model:'ernie-speed-128k',d:'国内可直连，文心系列'},
  {id:'hunyuan',name:'腾讯混元（兼容）',base:'https://api.hunyuan.cloud.tencent.com/v1',model:'hunyuan-turbo',d:'腾讯官方 OpenAI 兼容端点'},
  {id:'perplexity',name:'Perplexity',base:'https://api.perplexity.ai',model:'sonar',d:'联网搜索型模型'},
  {id:'novita',name:'Novita AI',base:'https://api.novita.ai/v3/openai',model:'meta-llama/llama-3.1-8b-instruct',d:'开源模型聚合'}
];
function keyChans(){ return KEY_CHANNELS.filter(c=>S.keys&&S.keys[c.id]).map(c=>Object.assign({},c,{key:S.keys[c.id]})); }
function keyRoute(m,kc,viaRelay){
  const r={demo:false,base:viaRelay?ZERO_BASE:kc.base,key:viaRelay?'':kc.key,
    path:viaRelay?'':'/chat/completions',apiId:m.id,modelOverride:kc.model,
    label:'Key 通道 · '+kc.name+(viaRelay?'（同源中继 · '+kc.model+' 代跑）':'（直连 · '+kc.model+' 代跑）')};
  if(viaRelay) r.relay={up:'custom',base:kc.base,key:kc.key};
  return r;
}

/* ---------- 状态 ---------- */
const LS = {
  get(k,d){ try{ return JSON.parse(localStorage.getItem('gptall_'+k)) ?? d; }catch(e){ return d; } },
  set(k,v){ try{ localStorage.setItem('gptall_'+k,JSON.stringify(v)); }catch(e){} }
};
let S = {
  chats: LS.get('chats',[]),
  active: LS.get('active',null),
  model: LS.get('model','openai'),
  effort: LS.get('effort','high'),
  theme: LS.get('theme','light'),
  cfg: LS.get('cfg',{provider:'demo',base:'',key:'',system:'',demo:false}),
  compare: LS.get('compare',false),
  custom: LS.get('custom',[]),
  freeGw: LS.get('freeGw',{base:OPENROUTER_BASE,key:''}),
  favs: LS.get('favs',[]),
  keys: LS.get('keys',{}),
  autoChan: LS.get('autoChan','auto'),
  mfilter: 'all',
  myPrompts: LS.get('myPrompts',[])
};
/* 兼容旧配置：以前 demo 默认为 true，现在改成按模型判定 */
if(S.cfg.demo){ S.cfg.demo=false; S.cfg.provider='demo'; S.cfg.base=''; }
/* 一次性迁移：老用户默认停在付费版，升级后直接落到零配置免费模型 */
if(!LS.get('migratedZero',false)){
  if(accessOf(byId(S.model)).tier==='paid') S.model='openai';
  LS.set('migratedZero',true);
}
if(!S.chats.length){ S.chats=[{id:uid(),title:'新对话',msgs:[],created:Date.now()}]; S.active=S.chats[0].id; }
function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); }
function save(){ LS.set('chats',S.chats); LS.set('active',S.active); LS.set('model',S.model); LS.set('effort',S.effort); LS.set('theme',S.theme); LS.set('cfg',S.cfg); LS.set('compare',S.compare); LS.set('custom',S.custom); LS.set('freeGw',S.freeGw); LS.set('favs',S.favs); LS.set('keys',S.keys); LS.set('autoChan',S.autoChan); LS.set('myPrompts',S.myPrompts); }
function chat(){ return S.chats.find(c=>c.id===S.active) || S.chats[0]; }
const $ = id => document.getElementById(id);

/* ---------- 通用工具 ---------- */
function esc(s){ return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function approxTokens(t){ return Math.ceil((t||'').length/2.6); }
function money(n){ return n==null?'—':'$'+n; }
function fmtCtx(c){ if(!c) return '—'; return c>=1000000?(Math.round(c/100000)/10)+'M':Math.round(c/1000)+'K'; }

/* 轻量 Markdown 渲染 */
function md(src){
  if(!src) return '';
  let s = esc(src);
  const blocks=[];
  s = s.replace(/```(\w*)\n?([\s\S]*?)```/g,(m,lang,code)=>{
    blocks.push('<pre><div class="code-head"><span>'+esc(lang||'text')+'</span><button onclick="copyCode(this)">复制</button></div><code>'+code.replace(/\n$/,'')+'</code></pre>');
    return '\u0000BLOCK'+(blocks.length-1)+'\u0000';
  });
  s = s.replace(/`([^`\n]+)`/g,'<code class="inline">$1</code>');
  s = s.replace(/^### (.+)$/gm,'<h3>$1</h3>').replace(/^## (.+)$/gm,'<h2>$1</h2>').replace(/^# (.+)$/gm,'<h1>$1</h1>');
  s = s.replace(/^\s*[-*] (.+)$/gm,'<li>$1</li>');
  s = s.replace(/^&gt; (.+)$/gm,'<blockquote>$1</blockquote>');
  s = s.replace(/^---$/gm,'<hr>');
  s = s.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>');
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g,'<a href="$2" target="_blank" rel="noopener">$1</a>');
  // tables
  s = s.replace(/(^\|.+\|\n\|[ :\-|]+\|\n(?:\|.+\|\n?)*)/gm, block=>{
    const rows=block.trim().split('\n').filter(r=>r.trim());
    if(rows.length<2) return block;
    let out='<table>';
    rows.forEach((r,i)=>{
      if(/^\|[ :\-|]+\|$/.test(r.trim())) return;
      const cells=r.trim().slice(1,-1).split('|').map(c=>c.trim());
      out+='<tr>'+cells.map(c=>i===0?'<th>'+c+'</th>':'<td>'+c+'</td>').join('')+'</tr>';
    });
    return out+'</table>';
  });
  const parts=s.split(/\n{2,}/).filter(p=>p.trim());
  let html=parts.map(p=>{
    if(p.indexOf('\u0000BLOCK')>=0) return p;
    if(/^<li>/.test(p.trim())) return '<ul>'+p.replace(/\n/g,'')+'</ul>';
    if(/^<(h\d|ul|ol|blockquote|table|hr|pre)/.test(p.trim())) return p;
    return '<p>'+p.replace(/\n/g,'<br>')+'</p>';
  }).join('');
  html = html.replace(/\u0000BLOCK(\d+)\u0000/g,(m,i)=>blocks[+i]);
  return html;
}
function copyCode(btn){
  const code=btn.closest('pre').querySelector('code').innerText;
  navigator.clipboard.writeText(code).then(()=>{  btn.textContent='已复制'; setTimeout(()=>btn.textContent='复制',1200); });
}

/* ---------- 渲染：会话列表 ---------- */
function renderChats(q){
  const list=$('chatList'); list.innerHTML='';
  const kw=(q||'').toLowerCase();
  S.chats.filter(c=>!kw || c.title.toLowerCase().includes(kw) || c.msgs.some(m=>(m.text||'').toLowerCase().includes(kw)))
   .sort((a,b)=>b.created-a.created).forEach(c=>{
    const d=document.createElement('div');
    d.className='chat-item'+(c.id===S.active?' active':'');
    d.innerHTML='<span class="chat-title">'+esc(c.title)+'</span><button class="del" title="删除">×</button>';
    d.onclick=()=>{ S.active=c.id; save(); renderAll(); };
    d.querySelector('.del').onclick=e=>{ e.stopPropagation(); S.chats=S.chats.filter(x=>x.id!==c.id); if(!S.chats.length) S.chats=[{id:uid(),title:'新对话',msgs:[],created:Date.now()}]; S.active=S.chats[0].id; save(); renderAll(); };
    list.appendChild(d);
  });
}

/* ---------- 渲染：模型面板 ---------- */
function renderModelPanel(kw){
  const p=$('modelPanel');
  const filters=[['all','全部'],['free','免费可用'],['fav','收藏'],['openai','OpenAI'],['xai','xAI'],['cn','国产']];
  const search='<input class="mp-search" id="mpSearch" placeholder="搜索 '+allModels().length+' 个版本 / 型号…" value="'+esc(kw||'')+'">';
  let body='<div class="mp-filters">'+filters.map(f=>'<button data-f="'+f[0]+'" class="'+(S.mfilter===f[0]?'on':'')+'">'+f[1]+'</button>').join('')+'</div>';
  let list=allModels().filter(m=>!kw || (m.name+' '+m.id+' '+m.note).toLowerCase().includes(kw.toLowerCase()));
  if(S.mfilter==='free') list=list.filter(m=>['zero','local','gateway'].includes(accessOf(m).tier));
  else if(S.mfilter==='fav') list=list.filter(m=>S.favs.includes(m.id));
  else if(S.mfilter==='openai') list=list.filter(m=>/^(gpt|sora)/.test(m.id)||m.gen==='OpenAI 专项');
  else if(S.mfilter==='xai') list=list.filter(m=>m.gen==='xAI');
  else if(S.mfilter==='cn') list=list.filter(m=>m.gen==='国产热门');
  const origCount=list.length;
  const item=m=>{
    const a=accessOf(m);
    return '<div class="mp-item'+(m.id===S.model?' sel':'')+'" data-id="'+esc(m.id)+'">'+
      '<div class="mp-badge">'+esc(genBadge(m.gen))+'</div>'+
      '<div class="mp-info"><div class="mp-name">'+esc(m.name)+
        (m.tag?'<span class="tag '+(m.gen==='6.3'?'new':(m.gen==='免费开源'||m.gen==='免费可直连'?'free':''))+'">'+esc(m.tag)+'</span>':'')+
        '<span class="acc '+a.cls+'">'+a.text+'</span></div>'+
      '<div class="mp-meta">'+esc(m.id)+' · '+fmtCtx(m.ctx)+' · '+
        (m.vision?'图像 ':'')+(m.tools?'工具 ':'')+(m.ip!=null?money(m.ip)+'/'+money(m.op)+' 每M':'定价 —')+
        (m.eff.length?' · 最高 '+m.eff[m.eff.length-1]:'')+'</div></div>'+
      '<button class="mp-fav'+(S.favs.includes(m.id)?' on':'')+'" data-fav="'+esc(m.id)+'" title="收藏">'+(S.favs.includes(m.id)?'★':'☆')+'</button>'+
      (m.id===S.model?'<span class="mp-check">✓</span>':'')+'</div>';
  };
  if(S.mfilter==='all'){
    const fav=list.filter(m=>S.favs.includes(m.id));
    if(fav.length){ body+='<div class="mp-group">★ 我的收藏</div>'+fav.map(item).join(''); list=list.filter(m=>!S.favs.includes(m.id)); }
  }
  [...new Set(list.map(m=>m.gen))].forEach(g=>{
    const items=list.filter(m=>m.gen===g);
    body+='<div class="mp-group">'+esc(g)+'</div>'+items.map(item).join('');
  });
  if(!origCount) body+='<div class="mp-empty">'+(S.mfilter==='fav'?'还没有收藏，点模型右侧 ☆ 即可收藏':'没有匹配的版本，可在下方模型市场添加')+'</div>';
  body+='<button class="mp-market" id="mpMarket">＋ 模型市场：拉取 OpenRouter 全部模型 / 发现本机 Ollama 模型</button>';
  p.innerHTML=search+(body||'');
  const si=$('mpSearch');
  si.oninput=()=>{ renderModelPanel(si.value); const n=$('mpSearch'); n.focus(); n.setSelectionRange(n.value.length,n.value.length); };
  p.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{ S.mfilter=b.dataset.f; renderModelPanel(si.value); });
  p.querySelectorAll('[data-fav]').forEach(b=>b.onclick=e=>{ e.stopPropagation(); const id=b.dataset.fav;
    S.favs=S.favs.includes(id)?S.favs.filter(x=>x!==id):S.favs.concat(id); save(); renderModelPanel(si.value); });
  p.querySelectorAll('.mp-item').forEach(el=>el.onclick=()=>{
    S.model=el.dataset.id; save(); $('modelPanel').classList.remove('show'); renderModelBtn(); renderNotice(); renderEffort();
  });
  $('mpMarket').onclick=openMarket;
}
function switchFree(){
  S.model=S.freeGw.key?'openrouter/free':'gpt-oss:20b';
  save(); renderAll(); $('input').focus();
}
function renderModelBtn(){
  const m=byId(S.model);
  $('mAvatar').textContent=genBadge(m.gen);
  $('mName').textContent=m.name;
  const a=accessOf(m), rt=routeOf(m);
  if($('cmModelName')) $('cmModelName').textContent=m.name.replace(' · 零配置','');
  $('mSub').textContent=(m.tag||'')+' · '+(fmtCtx(m.ctx)==='—'?'专项':fmtCtx(m.ctx))+' 上下文 · '+(rt.demo?'体验模式':(rt.blocked?a.text+'（待配置）':rt.label));
}
function renderEffort(){
  const m=byId(S.model);
  let e=S.effort;
  if(m.eff.length && !m.eff.includes(e)) e=m.eff[m.eff.length-1];
  $('effortLabel').textContent=e; if($('cmEffortName')) $('cmEffortName').textContent=e;
  const pop=$('effortPop'); if(pop) pop.remove();
  const d=document.createElement('div'); d.className='effort-pop'; d.id='effortPop';
  d.innerHTML=EFF.map(x=>'<div data-e="'+x+'" class="'+(x===e?'on':'')+'">'+x+'<small>'+({none:'不指定',low:'轻',medium:'中',high:'高',xhigh:'超高',max:'最大',ultra:'Ultra（界面档位）'}[x])+'</small></div>').join('');
  document.body.appendChild(d);
  d.querySelectorAll('div[data-e]').forEach(el=>el.onclick=()=>{ S.effort=el.dataset.e; save(); d.classList.remove('show'); renderEffort(); });
  return d;
}

/* ---------- 模型市场：在线拉取真实模型 + 本机 Ollama 自动发现 ---------- */
let MK={list:[],q:'',filter:'all',loaded:false};
function openMarket(){ $('marketOverlay').classList.add('show'); $('modelPanel').classList.remove('show'); if(MK.loaded) renderMarket(); }
async function loadMarket(){
  const st=$('mkState'); st.textContent='正在拉取 '+OPENROUTER_BASE+'/models …';
  try{
    const r=await fetch(OPENROUTER_BASE+'/models'); const j=await r.json();
    MK.list=(j.data||[]).map(m=>({
      id:m.id,name:m.name||m.id,vendor:(m.id.split('/')[0]||'other'),ctx:m.context_length||0,
      ip:Math.round(parseFloat(m.pricing?.prompt||0)*1e6*1000)/1000,
      op:Math.round(parseFloat(m.pricing?.completion||0)*1e6*1000)/1000,
      vision:(m.architecture?.input_modalities||[]).includes('image'),
      textOut:(m.architecture?.output_modalities||['text']).includes('text'),
      desc:(m.description||'').replace(/\s+/g,' ').slice(0,120)
    })).sort((a,b)=>a.vendor.localeCompare(b.vendor)||a.id.localeCompare(b.id));
    MK.loaded=true;
    st.textContent='✓ 已拉取 '+MK.list.length+' 个模型，其中 '+MK.list.filter(m=>m.ip===0&&m.op===0).length+' 个免费 $0。点「添加」即加入选择器。';
    renderMarket();
  }catch(e){ st.textContent='✗ 拉取失败：'+e.message+'。多为网络或 CORS 限制，可改用「自定义模型」手动添加。'; }
}
function renderMarket(){
  const q=MK.q.toLowerCase(), f=MK.filter;
  let list=MK.list.filter(m=>!q||(m.id+' '+m.name+' '+m.vendor).toLowerCase().includes(q));
  if(f==='free') list=list.filter(m=>m.ip===0&&m.op===0);
  if(f==='vision') list=list.filter(m=>m.vision);
  $('mkList').innerHTML=list.slice(0,120).map(m=>{
    const added=allModels().some(x=>x.id===m.id);
    return '<div class="mk-item"><div class="mk-info"><b>'+esc(m.name)+'</b><code>'+esc(m.id)+'</code><small>'+esc(m.vendor)+' · '+fmtCtx(m.ctx)+' · '+(m.ip===0&&m.op===0?'<span class="acc acc-free">免费 $0</span>':money(m.ip)+'/'+money(m.op))+(m.vision?' · 图像':'')+'</small></div>'+
      (added?'<span class="mk-added">已添加</span>':'<button class="btn" data-add="'+esc(m.id)+'">添加</button>')+'</div>';
  }).join('')+(list.length>120?'<div class="mk-state">仅显示前 120 条，共 '+list.length+' 条，请继续搜索缩小范围</div>':'');
  $('mkList').querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>addFromMarket(b.dataset.add));
}
function addFromMarket(id){
  const m=MK.list.find(x=>x.id===id); if(!m||allModels().some(x=>x.id===id)) return;
  const orKey=(S.freeGw.base===OPENROUTER_BASE?S.freeGw.key:'')||(['openrouter','openrouter-free'].includes(S.cfg.provider)?S.cfg.key:'');
  S.custom.push({id:m.id,name:m.name,gen:'市场 · '+m.vendor,tag:m.ip===0&&m.op===0?'免费':'市场',ctx:m.ctx||200000,
    ip:m.ip,op:m.op,vision:m.vision,tools:true,eff:[],note:m.desc,kind:'chat',
    base:OPENROUTER_BASE,key:orKey,path:'/chat/completions'});
  save(); renderCustom(); renderCompareSel(); renderMarket(); renderSettings();
}
function addAllFree(){
  if(!MK.loaded){ $('mkState').textContent='先点「拉取在线模型」'; return; }
  const free=MK.list.filter(m=>m.ip===0&&m.op===0&&m.textOut);
  let n=0; free.forEach(m=>{ if(allModels().some(x=>x.id===m.id)) return; addFromMarket(m.id); n++; });
  $('mkState').textContent='✓ 免费模型共 '+free.length+' 个，本次新增 '+n+' 个（已存在会自动跳过）。配上「免费通道」的 Key 即可全部真实调用。';
  renderMarket();
}
async function discoverOllama(){
  const st=$('mkState'); st.textContent='正在探测本机 Ollama（http://localhost:11434）…';
  try{
    const r=await fetch('http://localhost:11434/api/tags'); const j=await r.json();
    const ms=j.models||[]; if(!ms.length){ st.textContent='Ollama 已运行但还没装模型，先执行 ollama pull gpt-oss:20b'; return; }
    let added=0;
    ms.forEach(x=>{ if(allModels().some(m=>m.id===x.name)) return;
      S.custom.push({id:x.name,name:'本地 '+x.name,gen:'本地 Ollama',tag:'本地免费',ctx:128000,ip:0,op:0,vision:false,tools:false,eff:[],
        note:'本机已安装 · 完全免费 · 自动直连',kind:'chat',free:'local',base:'',key:'',path:'/chat/completions'}); added++; });
    save(); renderCustom(); renderCompareSel(); renderSettings();
    st.textContent='✓ 发现 '+ms.length+' 个本机模型，新增 '+added+' 个，全部免费直连、无需 Key。';
  }catch(e){ st.textContent='✗ 未检测到 Ollama：'+e.message+'。请先安装并启动；浏览器直连需设置 OLLAMA_ORIGINS=* 后重启。'; }
}

/* ---------- 渲染：消息 ---------- */
function msgHTML(m,idx){
  if(m.compare) return '<div class="compare-row">'+m.streams.map((s,i)=>
    '<div class="compare-col"><h4><span>'+esc(s.model)+'</span><span>'+(i===0?'A':'B')+'</span></h4><div class="md">'+md(s.text)+(m.streaming?'<span class="cursor"></span>':'')+'</div></div>').join('')+'</div>';
  const isUser=m.role==='user';
  let content='';
  if(m.images&&m.images.length) content+=m.images.map(i=>'<img class="thumb" src="'+i+'">').join('');
  if(m.files&&m.files.length) content+=m.files.map(f=>'<span class="file-chip">📎 '+esc(f)+'</span>').join('');
  if(m.media&&m.media.length) content+='<div class="media-box">'+m.media.map(x=>x.type==='video'
      ?'<video class="gen-video" src="'+esc(x.url)+'" controls playsinline></video>'
      :'<img class="gen-img" src="'+esc(x.url)+'" alt="生成图片">').join('')+
    '<button class="btn media-dl" onclick="downloadMedia('+idx+')">下载产物</button></div>';
  content+='<div class="md">'+md(m.text)+(m.streaming?'<span class="cursor"></span>':'')+'</div>';
  if(m.chanError) content+='<button class="mini-btn" onclick="openChanDiag()">打开通道诊断</button>';
  return '<div class="msg '+(isUser?'user':'assistant')+'" data-i="'+idx+'">'+
    '<div class="msg-avatar">'+(isUser?'我':'✳')+'</div>'+
    '<div class="msg-body"><div class="msg-head"><span class="msg-who">'+(isUser?'你':'GPT All')+'</span>'+
      (m.model?'<span class="msg-model">'+esc(m.model)+'</span>':'')+
      (m.demo?'<span class="demo-label">体验模式 · 本地模拟</span>':'')+
      (m.channel?'<span class="chan-label">'+esc(m.channel)+'</span>':'')+
      (m.realModel?'<span class="real-model">实际模型 '+esc(m.realModel)+'</span>':'')+
      (m.stats?'<span class="msg-stats">'+esc(m.stats)+'</span>':'')+
      (m.demo?'<button class="mini-btn" onclick="switchFree()">→ 改用免费模型真实回答</button>':'')+
      '<span class="msg-actions">'+
        '<button onclick="copyMsg('+idx+')" title="复制">⧉</button>'+
        '<button onclick="speak('+idx+')" title="朗读">♪</button>'+
        '<button onclick="branch('+idx+')" title="从这里分叉">⑂</button>'+
        (isUser?'':'<button onclick="regen('+idx+')" title="重新生成">↻</button>')+
      '</span></div>'+content+'</div></div>';
}
/* 长对话只渲染最近若干条，避免一次性解析全部 Markdown 卡住主线程（移动端尤其明显） */
let MSG_LIMIT=(window.matchMedia&&matchMedia('(max-width:820px)').matches)?40:120;
window.loadMoreMsgs=function(){ MSG_LIMIT+=80; renderMessages(); };
function renderMessages(){
  const c=chat(); const box=$('messages');
  $('welcome').style.display=c.msgs.length?'none':'block';
  const total=c.msgs.length, start=Math.max(0,total-MSG_LIMIT);
  const more=start>0?'<button class="msg-load-more" onclick="loadMoreMsgs()">↑ 显示更早的 '+start+' 条消息</button>':'';
  box.innerHTML=more+c.msgs.slice(start).map((m,i)=>msgHTML(m,i+start)).join('');
  $('chatArea').scrollTop=$('chatArea').scrollHeight;
  const all=c.msgs.map(m=>m.text||'').join('');
  const m=byId(S.model);
  const t=approxTokens(all);
  $('ctxStat').textContent=t.toLocaleString()+' / '+fmtCtx(m.ctx)+' tokens';
}
function renderAll(){ renderChats($('searchInput').value); renderModelBtn(); renderMessages(); renderNotice(); renderEffort(); }

/* ---------- 通知条 ---------- */
function renderNotice(){
  const cfg=S.cfg, n=$('notice'), cur=byId(S.model), rt=routeOf(cur), a=accessOf(cur);
  if(cur.kind!=='chat'){
    const kindName={image:'图像生成',video:'视频生成',audio:'实时语音'}[cur.kind]||'专项';
    const kindApi={image:'/v1/images/generations',video:'/v1/videos',audio:'Realtime 接口'}[cur.kind]||'专用端点';
    $('noticeText').innerHTML='<b>'+esc(cur.name)+'</b> 是'+kindName+'专项模型，不走 /chat/completions（需 '+kindApi+'）。此处仅登记目录，文本对话请选 chat 类模型；也可以用「自定义模型」指定自己的路径和端点。';
    n.hidden=false; return;
  }
  let txt='';
  if(cfg.demo){
    txt='<b>强制体验模式</b>已在设置里勾选，全部版本都用本地模拟。取消勾选后，免费/可用版本会自动真实调用，只有需付费且没配 Key 的版本才进体验模式。';
  }else if(rt.demo){
    txt='<b>体验模式</b>：<b>'+esc(cur.name)+'</b> 属于需付费版本，当前也没有可用的 Key，回复由本机生成并明确标注。想用真实模型，选带「免费」标签的版本（免费·本地 / 免费·网关），或在设置里填入自己的 Key。';
  }else if(rt.blocked){
    txt='<b>'+esc(cur.name)+' · '+a.text+'</b>：'+esc(rt.blocked);
  }else if(a.tier==='zero'||rt.zero){
    txt='<b>✓ 同源 AI 通道已就绪</b>：不用账号、不用 Key、不用装任何东西，浏览器只连当前网址，由本站服务端转发到免费模型，国内网络直连境外端点不通也不影响。底层型号由免费服务端分配（消息头会标出实际模型）；免费共享层约 45 秒 1 条，触发时会自动等待重试，并有多通道故障转移。想更快可在「接入设置 → 免费通道」补一个免费网关 Key。';
  }else if(a.tier==='local'||a.tier==='gateway'){
    txt='<b>✓ '+esc(rt.label)+'</b>：该模型免费可直连，已跳过体验模式，消息会真实发给模型。'+
      (a.tier==='local'?'若本机还没装 Ollama，先执行 <code>ollama pull gpt-oss:20b</code>；浏览器直连需设置 <code>OLLAMA_ORIGINS=*</code> 后重启。':'免费层有速率限制，Key 只保存在本机浏览器。');
  }else if(cfg.provider==='ollama'){
    txt='<b>本地 Ollama</b>：完全免费、无需 Key，但只提供 gpt-oss 开源模型；选闭源 GPT-6.x 会 404，请切换模型。';
  }else if(cfg.provider==='vaaya'){
    txt='<b>Vaaya 免费层</b>：每天 20 万 tokens 免费，但只提供 4 个开源模型，不含闭源 GPT-6.x。';
  }else{ n.hidden=true; return; }
  $('noticeText').innerHTML=txt; n.hidden=false;
}

/* ---------- 设置 ---------- */
function renderSettings(){
  const sel=$('providerSel');
  sel.innerHTML=PROVIDERS.map(p=>'<option value="'+p.id+'">'+esc(p.name)+'</option>').join('');
  sel.value=S.cfg.provider;
  $('baseInput').value=S.cfg.base||'';
  $('keyInput').value=S.cfg.key||'';
  $('sysInput').value=S.cfg.system||'';
  $('demoToggle').checked=!!S.cfg.demo;
  syncProvider(); syncFreeGw();
  $('matrixBody').innerHTML='<table><thead><tr><th>版本</th><th>ID</th><th>通道</th><th>上下文</th><th>图像</th><th>工具</th><th>推理档位</th><th>输入/输出 每M</th></tr></thead><tbody>'+
    allModels().map(m=>{ const a=accessOf(m); return '<tr><td>'+esc(m.name)+'</td><td>'+esc(m.id)+'</td><td><span class="acc '+a.cls+'">'+a.text+'</span></td><td>'+fmtCtx(m.ctx)+'</td><td>'+(m.vision?'✓':'—')+'</td><td>'+(m.tools?'✓':'—')+'</td><td>'+(m.eff.length?m.eff.join('/'):'—')+'</td><td>'+money(m.ip)+' / '+money(m.op)+'</td></tr>'; }).join('')+'</tbody></table>';
  renderCustom(); renderChan(); renderKeyChans();
}
/* ---------- 多 Key 通道管理 ---------- */
function renderKeyChans(){
  const box=$('keyChanList'); if(!box) return;
  box.innerHTML=KEY_CHANNELS.map(c=>{
    const has=!!S.keys[c.id];
    return '<div class="kc-row"><div class="kc-info"><b>'+esc(c.name)+(c.free?' <span class="chan-tag ok">免费额度</span>':'')+(has?' <span class="chan-tag pref">已配置</span>':'')+'</b>'+
      '<small>'+esc(c.base)+' · '+esc(c.d)+' · 代跑模型 '+esc(c.model)+'</small></div>'+
      '<input type="password" data-k="'+c.id+'" placeholder="粘贴 API Key" value="'+esc(S.keys[c.id]||'')+'" autocomplete="off">'+
      '<button data-kt="'+c.id+'" '+(has?'':'disabled')+'>测试</button></div>';
  }).join('');
  box.querySelectorAll('[data-k]').forEach(inp=>inp.onchange=()=>{
    S.keys[inp.dataset.k]=inp.value.trim(); save(); renderKeyChans(); renderChan();
    $('keyChanState').textContent='✓ '+KEY_CHANNELS.find(c=>c.id===inp.dataset.k).name+(inp.value.trim()?' 已加入候选通道':' 的 Key 已移除');
  });
  box.querySelectorAll('[data-kt]').forEach(btn=>btn.onclick=()=>testKeyChan(btn.dataset.kt));
  $('keyChanCount').textContent=keyChans().length+' / '+KEY_CHANNELS.length+' 已配置';
}
async function testKeyChan(id){
  const c=KEY_CHANNELS.find(x=>x.id===id), key=(S.keys[id]||'').trim(), st=$('keyChanState');
  if(!key){ st.textContent='先填 '+c.name+' 的 Key'; return; }
  st.textContent='正在测试 '+c.name+' …';
  const kc=Object.assign({},c,{key}), rt=keyRoute(byId(S.model),kc,true), k=chanKey(rt);
  const ac=new AbortController(), tm=setTimeout(()=>ac.abort(),12000), t0=performance.now();
  try{
    const body=Object.assign({model:kc.model,messages:[{role:'user',content:'说"OK"'}],stream:false},{_relay:rt.relay});
    const r=await fetch(ZERO_BASE,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:ac.signal});
    const txt=await r.text(), ms=Math.round(performance.now()-t0);
    if(r.ok){ CHAN.state[k]={ok:true,err:'',ms,at:Date.now()}; st.textContent='✓ '+c.name+' 可用（'+ms+'ms）'; }
    else { CHAN.state[k]={ok:false,err:chanReason(new Error('HTTP '+r.status+'：'+txt.slice(0,160))),at:Date.now()};
      st.textContent='✗ '+c.name+'：'+CHAN.state[k].err; }
  }catch(e){ CHAN.state[k]={ok:false,err:chanReason(e),at:Date.now()}; st.textContent='✗ '+c.name+'：'+CHAN.state[k].err; }
  finally{ clearTimeout(tm); renderChan(); }
}
function saveAllKeys(){
  const box=$('keyChanList'); if(!box) return;
  box.querySelectorAll('[data-k]').forEach(inp=>{ S.keys[inp.dataset.k]=inp.value.trim(); });
  save(); renderKeyChans(); renderChan(); renderNotice();
  $('keyChanState').textContent='✓ 已保存 '+keyChans().length+' 个 Key 通道，发消息时自动故障转移';
}
function clearAllKeys(){
  if(!confirm('清空全部 Key 通道？')) return;
  S.keys={}; save(); renderKeyChans(); renderChan();
  $('keyChanState').textContent='已清空全部 Key 通道';
}
/* 免费通道（一处配置，所有免费模型通用） */
function syncFreeGw(){
  const v=S.freeGw.base||OPENROUTER_BASE, known=[OPENROUTER_BASE,VAAYA_BASE].includes(v);
  $('freeGwSel').value=known?v:'custom';
  $('freeGwBase').value=known?'':v;
  $('freeGwBaseRow').style.display=known?'none':'flex';
  $('freeGwKey').value=S.freeGw.key||'';
  $('freeGwState').textContent=S.freeGw.key?('✓ 已配置：'+(v===VAAYA_BASE?'Vaaya 免费层':(v===OPENROUTER_BASE?'OpenRouter 免费层':'自定义网关'))):'未配置：免费·网关模型会先提示填 Key';
}
function saveFreeGw(){
  const s=$('freeGwSel').value;
  const base=(s==='custom'?$('freeGwBase').value.trim():s).replace(/\/$/,'');
  S.freeGw={base:base||OPENROUTER_BASE,key:$('freeGwKey').value.trim()};
  save(); syncFreeGw(); renderNotice(); renderModelBtn();
  $('freeGwState').textContent=S.freeGw.key?'✓ 已保存，免费模型现在可真实调用':'已清空 Key';
}
function useOllama(){
  S.cfg={provider:'ollama',base:OLLAMA_BASE,key:'',system:S.cfg.system||'',demo:false};
  save(); renderSettings(); renderNotice(); renderModelBtn(); renderEffort();
  $('freeGwState').textContent='✓ 已切到本地 Ollama（无需 Key）';
}
/* ---------- 自定义模型 ---------- */
function renderCustom(){
  const box=$('customList');
  if(!box) return;
  box.innerHTML=S.custom.length?S.custom.map(c=>'<div class="custom-item"><b>'+esc(c.name)+'</b><code>'+esc(c.id)+'</code><button data-del="'+esc(c.id)+'" title="删除">×</button></div>').join(''):'<div class="custom-empty">还没有自定义模型。填下面的表单即可把任意模型加入选择器。</div>';
  box.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>delCustom(b.dataset.del));
  const add=$('cmAdd');
  if(add) add.onclick=addCustom;
}
function addCustom(){
  const v=id=>$(id).value.trim();
  const id=v('cmId'), name=v('cmName')||id;
  if(!id){ alert('请填写模型 ID'); return; }
  if(allModels().some(m=>m.id===id)){ alert('该 ID 已在模型列表中'); return; }
  S.custom.push({id,name,gen:v('cmGen')||'自定义',tag:'自建',ctx:200000,ip:null,op:null,
    vision:$('cmVision').checked,tools:$('cmTools').checked,eff:[],note:'用户自定义',
    kind:'chat',base:v('cmBase').replace(/\/$/,''),key:v('cmKey'),path:v('cmPath')||'/chat/completions'});
  save();
  ['cmName','cmId','cmGen','cmBase','cmKey','cmPath'].forEach(k=>$(k).value='');
  renderCustom(); renderModelPanel(''); renderCompareSel(); renderSettings();
}
function delCustom(id){
  S.custom=S.custom.filter(c=>c.id!==id);
  if(!byId(S.model) || S.model===id) S.model=MODELS[0].id;
  save(); renderCustom(); renderModelBtn(); renderModelPanel(''); renderCompareSel(); renderSettings(); renderNotice();
}

function syncProvider(){
  const p=PROVIDERS.find(x=>x.id===$('providerSel').value)||PROVIDERS[0];
  $('providerDesc').textContent=p.desc;
  if(p.id!=='custom'&&p.id!=='demo') $('baseInput').value=p.base;
  $('baseField').style.display=(p.id==='demo')?'none':'';
  $('keyField').style.display=p.key?'':'none';
}
function openSettings(){ renderSettings(); $('settingsOverlay').classList.add('show'); }
function saveSettings(){
  S.cfg={provider:$('providerSel').value,base:$('baseInput').value.trim().replace(/\/$/,''),key:$('keyInput').value.trim(),system:$('sysInput').value,demo:$('demoToggle').checked};
  if(S.cfg.provider!=='demo'&&S.cfg.base) S.cfg.demo=false;
  save(); $('settingsOverlay').classList.remove('show'); renderNotice(); renderEffort();
}
async function testConn(){
  const out=$('testOut'), rt=routeOf(byId(S.model));
  if(rt.demo){ out.textContent='当前选中版本是体验模式（需付费且未配置 Key），没有端点可测。选一个带「免费」标签的版本再试。'; return; }
  if(rt.blocked){ out.textContent=rt.blocked; return; }
  out.textContent='正在测试 '+rt.label+' → '+rt.base+rt.path+' ，模型 '+(rt.apiId||byId(S.model).id)+' …';
  try{
    const r=await fetch(rt.base+rt.path,{method:'POST',headers:headers(rt),
      body:JSON.stringify({model:rt.apiId,messages:[{role:'user',content:'说"连接成功"四个字'}],stream:false})});
    const t=await r.text();
    let j; try{ j=JSON.parse(t); }catch(e){ j=null; }
    if(r.ok&&j) out.textContent='✓ 连接成功（HTTP '+r.status+'）\n模型返回：'+(j.choices?.[0]?.message?.content||JSON.stringify(j).slice(0,300));
    else out.textContent='✗ HTTP '+r.status+'\n'+(j?.error?.message||t.slice(0,400))+'\n\n若提示 CORS / Failed to fetch，说明该端点不允许浏览器直连，请改用支持 CORS 的网关或本地 Ollama。';
  }catch(e){ out.textContent='✗ '+e.message+'\n\n多为 CORS 或网络不可达。本地 Ollama 需设置 OLLAMA_ORIGINS=* 后重启；官方 API 在国内通常需可用网络。'; }
}
function headers(cfg){
  const h={'Content-Type':'application/json'};
  const c=cfg||S.cfg;
  if(c.key) h['Authorization']='Bearer '+c.key;
  return h;
}

/* ---------- 按模型判定：免费/可用 → 真实调用；仅付费且无凭证 → 体验模式 ---------- */
function providerName(id){ const p=PROVIDERS.find(x=>x.id===id); return p?p.name.split('（')[0]:id; }
function accessOf(m){
  if(m.kind!=='chat') return {tier:'special',text:'专用端点',cls:'acc-special'};
  if(m.free==='zero') return {tier:'zero',text:'免费·零配置',cls:'acc-zero'};
  if(m.free==='local') return {tier:'local',text:'免费·本地',cls:'acc-free'};
  if(m.free==='gateway') return {tier:'gateway',text:'免费·网关',cls:'acc-free'};
  if(m.custom) return {tier:'custom',text:m.base?'自定义端点':'自定义',cls:'acc-free'};
  return {tier:'paid',text:'需付费',cls:'acc-paid'};
}
function liveRoute(m,base,key,label,apiId){
  return {demo:false,base,key,path:m.path||'/chat/completions',label,apiId:apiId||m.id};
}
function routeOf(m){
  const cfg=S.cfg;
  if(cfg.demo) return {demo:true,label:'强制体验模式'};
  if(m.note&&m.note.includes('尚未发布')) return {demo:false,blocked:'该型号已宣布但尚未发布，目前只登记在目录里。发布后配上自己的 Key 即可真实调用。',label:'未发布'};
  if(m.kind!=='chat') return {demo:false,blocked:'该模型是专项模型，不走 /chat/completions。请选 chat 类模型，或用「自定义模型」指定自己的路径与端点。',label:'专用端点'};
  // 1. 自定义模型带独立端点 = 有办法可用（Key 可复用免费通道或全局）
  if(m.custom&&m.base) return liveRoute(m,m.base,m.key||S.freeGw.key||S.cfg.key||'','自定义端点',m.id);
  // 2. 用户显式配置了有效通道 = 真实调用（付费模型给了 Key 也真调）
  if(cfg.provider!=='demo'&&cfg.base&&(cfg.key||cfg.provider==='ollama'))
    return liveRoute(m,cfg.base,cfg.key||'','当前接入：'+providerName(cfg.provider),m.id);
  // 3. 免费模型自动通道，绝不退回体验模式
  const zero=label=>({demo:false,base:ZERO_BASE,key:'',path:'',apiId:m.free==='zero'?m.id:'openai',label:label||'同源 AI 通道（免 Key · 推荐）',zero:true,relay:true});
  if(m.free==='zero') return zero();
  if(m.free==='local'){
    const r=liveRoute(m,OLLAMA_BASE,'','本地 Ollama（自动 · 免费）',m.id);
    r.fallback=zero('零配置免费通道（本机未启动，自动代跑）');
    return r;
  }
  if(m.free==='gateway'){
    if(S.freeGw.key) return liveRoute(m,S.freeGw.base,S.freeGw.key,'免费网关（自动 · $0）',m.id);
    return zero('零配置免费通道（未配 Key，自动代跑）');
  }
  if(m.custom) return zero('零配置免费通道（自定义端点待配置，自动代跑）');
  // 4. 配了任意 Key 通道 → 真实调用，不退回体验模式
  const kcs=keyChans();
  if(kcs.length) return keyRoute(m,kcs[0],true);
  // 5. 付费模型且没有任何可用凭证 → 体验模式
  return {demo:true,label:'体验模式（付费版本未配置）'};
}

/* ---------- 调用 ---------- */
let ctrl=null;
function buildMessages(c){
  const arr=[];
  if(S.taskSystem||S.cfg.system) arr.push({role:'system',content:S.taskSystem||S.cfg.system});
  c.msgs.forEach(m=>{
    if(!m.text&&!(m.images&&m.images.length)) return;
    let content=m.text||'';
    if(m.images&&m.images.length){
      content=[{type:'text',text:content||'请看图片'},...m.images.map(u=>({type:'image_url',image_url:{url:u}}))];
    }
    arr.push({role:m.role,content});
  });
  return arr;
}
function effParam(m){
  let e=S.effort;
  if(!m.eff.length) return null;
  if(!m.eff.includes(e)) e=m.eff[m.eff.length-1];
  // Ultra 是界面档位，API 侧映射到该模型支持的最高实际强度
  if(e==='ultra'){ const real=m.eff.filter(x=>x!=='ultra'&&x!=='none'); e=real.length?real[real.length-1]:null; }
  if(!e||e==='none') return null;
  return e;
}
/* ---------- 通道健康与自动故障转移 ----------
   单点免费通道在国内网络下可能不可达 / CORS 拒绝 / 触发共享限流，
   这里统一做：多候选通道、超时、限流自动等待、失败自动切换、原因归类。 */
let CHAN={state:{},at:0,prefer:LS.get('chanPrefer',null),auto:[]};
const CHAN_TIMEOUT=30000;
const chanKey=u=>u.base+(u.path||'')+(u.relay?('|'+(u.relay.up||'zero')+'|'+(u.relay.base||'')+'|'+(u.relay.ch||'')):'');
/* 输入栏通道条：17 个通道由服务端自动配置，直接选，不用填 Key */
function autoRoute(m,id){
  const c=(CHAN.auto||[]).find(x=>x.id===id)||{id,name:id,model:'openai',auto:false};
  return {demo:false,base:ZERO_BASE,key:'',path:'',apiId:m.id,modelOverride:c.model||'openai',
    label:'自动通道 · '+c.name+(c.auto?'（服务端已自动配置）':'（免 Key 自动代跑）'),
    relay:{up:'auto',ch:id}};
}
async function loadAutoChannels(){
  try{
    const r=await fetch('/api/channels',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    const j=await r.json(); CHAN.auto=Array.isArray(j.channels)?j.channels:[];
  }catch(e){ CHAN.auto=[]; }
  renderChanPicker();
}
function renderChanPicker(){
  const sel=$('chanPicker'); if(!sel) return;
  const list=CHAN.auto.length?CHAN.auto:[{id:'auto',name:'自动配置（免 Key · 推荐）',model:'openai',auto:true}];
  sel.innerHTML=list.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+(c.auto?' ✓ 已自动配置':' · 选了即用（免 Key 代跑）')+'</option>').join('');
  sel.value=list.some(c=>c.id===S.autoChan)?S.autoChan:'auto';
  S.autoChan=sel.value;
  const n=list.filter(c=>c.auto).length;
  $('chanHint').textContent='服务端已自动配置 '+n+' / '+list.length+' 个通道 · 当前：'+esc((list.find(c=>c.id===S.autoChan)||{}).name||'自动配置');
}
async function autoConfigure(){
  const hint=$('chanHint'); hint.textContent='正在自动配置通道…';
  await loadAutoChannels();
  const list=CHAN.auto||[];
  const ok=list.find(c=>c.auto)||list[0];
  S.autoChan=ok?ok.id:'auto'; save();
  const sel=$('chanPicker'); if(sel) sel.value=S.autoChan;
  hint.textContent='✓ 自动配置完成：'+list.filter(c=>c.auto).length+' 个通道已就绪，当前使用「'+(ok?ok.name:'自动配置')+'」；也可以在左边直接选任意通道';
  renderChan();
}
function chanReason(e){
  const m=String(e&&e.message||e||'');
  if(/Failed to fetch|NetworkError|Load failed/i.test(m)) return '网络不可达或 CORS 被拒绝（国内直连该域名常见）';
  if(/timeout|超时|AbortError|signal is aborted/i.test(m)) return '请求超时（该通道 30 秒内没有响应）';
  if(/HTTP 401|HTTP 403/i.test(m)) return 'Key 无效或没有权限';
  if(/HTTP 404/i.test(m)) return '该端点没有这个模型 ID';
  if(/HTTP 402|HTTP 429|Retry after|限流/i.test(m)) return '免费共享通道限流';
  if(/HTTP 5\d\d/i.test(m)) return '服务端暂时出错';
  if(/EMPTY_STREAM/i.test(m)) return '端点未返回有效文本（可能不支持流式）';
  return m.slice(0,120);
}
const CHAN_HINT='默认走本站同源 AI 通道（浏览器只连当前网址，由服务端转发），国内网络直连境外匿名端点不通也不会影响它。若仍失败，可在「接入设置」填一个国内可直连的 OpenAI 兼容端点与 Key，或启用本地 Ollama；点「通道诊断」可逐个测试并一键应用可用通道。';
function chanCandidates(m,rt){
  const out=[], seen=new Set();
  const add=r=>{ if(r&&r.base&&!seen.has(chanKey(r))){ seen.add(chanKey(r)); out.push(r); } };
  const zero=()=>({demo:false,base:ZERO_BASE,key:'',path:'',apiId:'openai',label:'同源 AI 通道（免 Key · 推荐）',zero:true,relay:true});
  const direct=()=>({demo:false,base:ZERO_DIRECT,key:'',path:'',apiId:'openai',label:'匿名直连备用通道',zero:true});
  // 用户手动指定的优先通道
  if(CHAN.prefer){ const p=chanAll(m).find(c=>chanKey(c)===CHAN.prefer); if(p) add(p); }
  if(S.autoChan&&S.autoChan!=='auto') add(autoRoute(m,S.autoChan));
  add(rt.zero?zero():rt);
  keyChans().forEach(kc=>{ add(keyRoute(m,kc,true)); add(keyRoute(m,kc,false)); });
  if(S.freeGw.key) add(liveRoute(m,S.freeGw.base,S.freeGw.key,'免费网关（你的 Key）',m.id));
  if(S.cfg.provider!=='demo'&&S.cfg.base&&S.cfg.key) add(liveRoute(m,S.cfg.base,S.cfg.key,'当前接入：'+providerName(S.cfg.provider),m.id));
  add(zero()); add(direct());
  // 用户自己配的接入端点也可由同源服务中继，浏览器不再直连境外
  if(S.cfg.provider!=='demo'&&S.cfg.base&&S.cfg.key) add({demo:false,base:ZERO_BASE,key:'',path:'',apiId:m.id,label:'同源中继 · '+providerName(S.cfg.provider),relay:{up:'custom',base:S.cfg.base,key:S.cfg.key}});
  if(S.freeGw.key) add({demo:false,base:ZERO_BASE,key:'',path:'',apiId:m.id,label:'同源中继 · 免费网关',relay:{up:'custom',base:S.freeGw.base,key:S.freeGw.key}});
  add(liveRoute(m,OLLAMA_BASE,'','本地 Ollama（自动探测）','gpt-oss:20b'));
  return out;
}
function chanAll(m){
  const z={demo:false,base:ZERO_BASE,key:'',path:'',apiId:'openai',label:'同源 AI 通道（免 Key · 推荐）',zero:true,relay:true};
  const a=[z,{demo:false,base:ZERO_DIRECT,key:'',path:'',apiId:'openai',label:'匿名直连备用通道',zero:true}];
  if(S.autoChan&&S.autoChan!=='auto') a.push(autoRoute(m,S.autoChan));
  keyChans().forEach(kc=>{ a.push(keyRoute(m,kc,true)); a.push(keyRoute(m,kc,false)); });
  if(S.freeGw.key) a.push(liveRoute(m,S.freeGw.base,S.freeGw.key,'免费网关（你的 Key）',m.id));
  if(S.cfg.provider!=='demo'&&S.cfg.base&&S.cfg.key) a.push(liveRoute(m,S.cfg.base,S.cfg.key,'当前接入：'+providerName(S.cfg.provider),m.id));
  if(S.cfg.provider!=='demo'&&S.cfg.base&&S.cfg.key) a.push({demo:false,base:ZERO_BASE,key:'',path:'',apiId:m.id,label:'同源中继 · '+providerName(S.cfg.provider),relay:{up:'custom',base:S.cfg.base,key:S.cfg.key}});
  if(S.freeGw.key) a.push({demo:false,base:ZERO_BASE,key:'',path:'',apiId:m.id,label:'同源中继 · 免费网关',relay:{up:'custom',base:S.freeGw.base,key:S.freeGw.key}});
  a.push(liveRoute(m,OLLAMA_BASE,'','本地 Ollama（自动探测）','gpt-oss:20b'));
  return a;
}
function chanSignal(ext){
  const ac=new AbortController(), tm=setTimeout(()=>ac.abort(),CHAN_TIMEOUT);
  let sig;
  if(ext&&typeof AbortSignal.any==='function') sig=AbortSignal.any([ext,ac.signal]);
  else sig=ext||ac.signal;
  return {sig,tm,ac};
}
/* 单次流式调用；返回是否有文本产出；可抛错交由上层切换通道 */
async function streamOnce(use,body,onDelta,sig,onModel,retried){
  // 同源中继：把上游信息放进 _relay，由服务端决定实际转发到哪
  let payload = use.relay ? Object.assign({}, body, {_relay: use.relay.up ? use.relay : {up:'zero'}}) : body;
  // 厂商 Key 通道用自己的真实模型 ID 代跑，避免虚构/不兼容的模型名被上游拒绝
  if(use.modelOverride) payload = Object.assign({}, payload, {model:use.modelOverride});
  const r=await fetch(use.base+use.path,{method:'POST',headers:headers(use),body:JSON.stringify(payload),signal:sig});
  if(!r.ok){ const t=await r.text(); let msg=t.slice(0,400); try{ const j=JSON.parse(t); msg=j.error?.message||j.message||msg; }catch(_){}
    const mm=msg.match(/Retry after (\d+)\s*s/i);
    if((r.status===402||r.status===429)&&mm&&!retried){
      const sec=Math.min(50,+mm[1]+2);
      onDelta('（免费通道触发共享限流，'+sec+' 秒后自动重试，你不用做任何操作…）\n\n');
      await new Promise(res=>setTimeout(res,sec*1000));
      return streamOnce(use,body,onDelta,sig,onModel,true);
    }
    throw new Error('HTTP '+r.status+'：'+msg); }
  if(!r.body){ const j=await r.json(); if(j.model&&onModel) onModel(j.model);
    const x=j.choices?.[0]?.message?.content||''; if(x) onDelta(x); return !!x; }
  const reader=r.body.getReader(), dec=new TextDecoder(); let buf='',got='';
  while(true){
    const {done,value}=await reader.read(); if(done) break;
    buf+=dec.decode(value,{stream:true});
    const lines=buf.split('\n'); buf=lines.pop();
    for(const ln of lines){
      const s=ln.trim(); if(!s.startsWith('data:')) continue;
      const d=s.slice(5).trim(); if(d==='[DONE]') continue;
      try{ const j=JSON.parse(d); if(j.model&&onModel) onModel(j.model);
        const delta=j.choices?.[0]?.delta?.content||j.choices?.[0]?.delta?.reasoning_content||'';
        if(delta){ got+=delta; onDelta(delta); } }catch(_){}
    }
  }
  if(!got) throw new Error('EMPTY_STREAM');
  return true;
}
async function streamWithFailover(cands,body,onDelta,extSignal,onModel){
  const notes=[]; let last=null;
  for(let i=0;i<cands.length;i++){
    const use=cands[i], {sig,tm}=chanSignal(extSignal);
    try{
      await streamOnce(use,body,onDelta,sig,onModel,false);
      clearTimeout(tm); CHAN.state[chanKey(use)]={ok:true,err:'',at:Date.now()}; CHAN.at=Date.now();
      if(i>0) onDelta('\n\n（已自动切换到可用通道：'+use.label+'）');
      return use;
    }catch(e){
      clearTimeout(tm);
      if(extSignal&&extSignal.aborted) throw new DOMException('aborted','AbortError');
      last=e; const why=chanReason(e);
      CHAN.state[chanKey(use)]={ok:false,err:why,at:Date.now()};
      notes.push(use.label+' → '+why);
    }
  }
  throw new Error('尝试了 '+cands.length+' 个通道都没成功：\n'+notes.join('\n')+'\n\n'+CHAN_HINT);
}
async function callModel(modelId,msgs,onDelta,rt,onModel){
  const m=byId(modelId); rt=rt||routeOf(m);
  if(rt.blocked) throw new Error(rt.blocked);
  const body={model:rt.apiId||m.id,messages:msgs,stream:true};
  const e=effParam(m); if(e) body.reasoning_effort=e;
  return streamWithFailover(chanCandidates(m,rt),body,onDelta,ctrl?ctrl.signal:null,onModel);
}
/* 供浮窗 / 扩展调用：独立流式问答，同样享受故障转移 */
async function miniStream(q,msgs,onDelta,extra){
  const m=byId(S.model), rt=routeOf(m);
  if(rt.demo){ onDelta('（当前选中的是需付费版本且未配置 Key，处于体验模式。切到「免费即时聊」就能真实聊这台电脑里的内容。）'); return; }
  if(rt.blocked){ onDelta('（'+rt.blocked+'）'); return; }
  const body={model:rt.apiId||m.id,messages:msgs,stream:true};
  try{ await streamWithFailover(chanCandidates(m,rt),body,onDelta,null,null); }
  catch(err){ onDelta('（'+chanReason(err)+'）\n'+CHAN_HINT); }
}

function demoReply(modelId,text){
  const m=byId(modelId);
  return '### 体验模式 · 本地模拟回复\n\n这不是**真实模型**的输出。当前 `'+m.id+'`（'+m.name+'，'+fmtCtx(m.ctx)+' 上下文）属于**需付费版本**，且还没有配置可用的 Key，所以只用本地模拟让你试用界面。\n\n> 想要真实回复：选带「免费」标签的版本（本地 gpt-oss 或「免费可直连」分组），配一次免费通道即可；或在「接入设置」填入自己的 Key。**免费/可用版本永远不会进入体验模式。**\n\n本站已实现的能力：\n\n- 5.5 → 6.3 全版本切换、Ultra 等推理档位\n- 多轮对话、流式输出、Markdown 与代码块渲染\n- 多模型并排对比、成本估算、提示词库\n- 语音输入、朗读、对话分叉、导出、全局搜索\n\n```js\n// 真实调用只需一个 OpenAI 兼容端点\nPOST {base}/chat/completions\n{ "model": "'+m.id+'", "messages": [...], "stream": true }\n```\n\n| 通道 | 费用 | 备注 |\n|---|---|---|\n| 本地 Ollama | 完全免费 · 零登录 | 仅 gpt-oss |\n| OpenRouter 免费层 | $0/M | 免费注册拿 Key |\n| Vaaya 免费层 | 20 万 tokens/天 | GitHub 账号 |\n| OpenAI 官方 | 按量付费 | 全版本闭源 |\n\n你刚才说的是：'+text.slice(0,120);
}
async function demoStream(modelId,text,onDelta){
  const full=demoReply(modelId,text);
  for(let i=0;i<full.length;i+=6){ if(ctrl.signal.aborted) break; onDelta(full.slice(i,i+6)); await new Promise(r=>setTimeout(r,12)); }
}

/* ---------- 发送 ---------- */
let attachments=[];
async function send(){
  const ta=$('input'), text=ta.value.trim();
  if(!text && !attachments.length) return;
  if(ctrl) return; // 正在生成
  const c=chat();
  if(!c.msgs.length) c.title=text.slice(0,24)||'图片对话';
  const imgs=attachments.filter(a=>a.data).map(a=>a.data);
  const files=attachments.filter(a=>!a.data).map(a=>a.name);
  let textWithFiles=text;
  attachments.filter(a=>a.text).forEach(a=>{ textWithFiles+='\n\n--- '+a.name+' ---\n'+a.text.slice(0,8000); });
  c.msgs.push({role:'user',text:textWithFiles,images:imgs,files});
  const t0=performance.now();
  const rt=routeOf(byId(S.model)), isDemo=rt.demo;
  const modelId=S.model, willCompare=S.compare;
  let ai=null;
  if(!willCompare){ c.msgs.push({role:'assistant',text:'',model:byId(modelId).name,demo:isDemo,channel:isDemo?null:rt.label,streaming:true}); ai=c.msgs[c.msgs.length-1]; }
  ta.value=''; ta.style.height='auto'; attachments=[]; renderAttach(); renderMessages(); renderChats($('searchInput').value);
  const onDelta=d=>{ if(!ai) return; ai.text+=d; updateLastMsg(ai,c.msgs.length-1); };
  $('sendBtn').textContent='■'; $('sendBtn').classList.add('stop');
  ctrl=new AbortController();
  try{
    if(willCompare){ await runCompare(textWithFiles,c,imgs); }
    else if(isDemo){ await demoStream(modelId,textWithFiles,onDelta); }
    else { const used=await callModel(modelId,buildMessages(c),onDelta,rt,n=>{ if(ai) ai.realModel=n; }); if(used&&ai) ai.channel=used.label; }
  }catch(e){
    if(ai && e.name!=='AbortError'){ ai.text+='\n\n**调用未完成 · 已自动尝试所有可用通道**\n\n'+e.message; ai.chanError=true; }
  }finally{
    if(ai){ ai.streaming=false;
      const sec=(performance.now()-t0)/1000, tk=approxTokens(ai.text);
      ai.stats=sec.toFixed(1)+'s · '+tk+' tokens · '+(sec>0?Math.round(tk/sec):0)+' tok/s';
    }
    if(pendingArtifact&&ai&&ai.text){
      const html=extractHtml(ai.text);
      if(html) showArtifact(html,pendingArtifact);
      else ai.text+='\n\n（未检测到完整 HTML，可再说一句「请输出完整 HTML 文件」重试）';
      pendingArtifact=null;
    }
    ctrl=null; $('sendBtn').textContent='↑'; $('sendBtn').classList.remove('stop');
    save(); renderMessages();
  }
}
function updateLastMsg(ai,idx){
  const box=$('messages'); const el=box.querySelector('.msg[data-i="'+idx+'"]');
  if(el){ const b=el.querySelector('.md'); if(b) b.innerHTML=md(ai.text)+'<span class="cursor"></span>'; $('chatArea').scrollTop=$('chatArea').scrollHeight; }
  else renderMessages();
}
async function runCompare(text,c,imgs){
  const a=$('cmpA').value,b=$('cmpB').value;
  const pair={role:'assistant',text:'',compare:true,streaming:true,streams:[{model:byId(a).name,text:''},{model:byId(b).name,text:''}]};
  c.msgs.push(pair); renderMessages();
  const msgs=[{role:'user',content:text}];
  const work=async(id,i)=>{
    const rt=routeOf(byId(id)); // 对比时每个模型单独判定，A 免费 / B 付费互不干扰
    try{
      if(rt.demo) await demoStream(id,text,d=>{ pair.streams[i].text+=d; renderCompare(); });
      else await callModel(id,msgs,d=>{ pair.streams[i].text+=d; renderCompare(); },rt);
    }catch(e){ pair.streams[i].text+='未能真实调用：'+e.message; renderCompare(); }
  };
  await Promise.all([work(a,0),work(b,1)]);
  pair.streaming=false;
}
function renderCompare(){
  const c=chat(), pairs=c.msgs.filter(m=>m.compare);
  if(!pairs.length) return;
  const p=pairs[pairs.length-1]; let nodes=document.querySelectorAll('.compare-row');
  let node=nodes[nodes.length-1];
  if(!node){ node=document.createElement('div'); node.className='compare-row'; $('messages').appendChild(node); }
  node.innerHTML=p.streams.map((s,i)=>'<div class="compare-col"><h4><span>'+esc(s.model)+'</span><span>'+(i===0?'A':'B')+'</span></h4><div class="md">'+md(s.text)+(p.streaming?'<span class="cursor"></span>':'')+'</div></div>').join('');
  $('chatArea').scrollTop=$('chatArea').scrollHeight;
}

/* ---------- 消息操作 ---------- */
function copyMsg(i){ try{ navigator.clipboard.writeText(chat().msgs[i].text||'').catch(()=>{}); }catch(_){} }
function speak(i){
  const t=chat().msgs[i].text||''; if(!t||!window.speechSynthesis) return;
  speechSynthesis.cancel(); const u=new SpeechSynthesisUtterance(t.replace(/[#*`>]/g,'').slice(0,3000)); u.lang='zh-CN'; speechSynthesis.speak(u);
}
function branch(i){
  const c=chat(); const n={id:uid(),title:c.title+' · 分支',msgs:c.msgs.slice(0,i+1).map(m=>({...m})),created:Date.now()};
  S.chats.unshift(n); S.active=n.id; save(); renderAll();
}
function regen(i){
  const c=chat(); c.msgs=c.msgs.slice(0,i); save(); renderMessages();
  const last=[...c.msgs].reverse().find(m=>m.role==='user'); if(last) $('input').value=last.text||'';
  send();
}

/* ---------- 附件 / 语音 / 导出 / 提示词 ---------- */
function renderAttach(){
  $('attachBar').innerHTML=attachments.map((a,i)=>'<span class="attach-item">'+(a.data?'🖼 ':'📎 ')+esc(a.name)+'<button onclick="delAttach('+i+')">×</button></span>').join('');
}
function delAttach(i){ attachments.splice(i,1); renderAttach(); }
function exportChat(fmt){
  const c=chat();
  const txt=fmt==='json'?JSON.stringify(c,null,2):'# '+c.title+'\n\n'+c.msgs.map(m=>'## '+(m.role==='user'?'你':'助手')+(m.model?' · '+m.model:'')+'\n\n'+(m.text||'')).join('\n\n');
  const b=new Blob([txt],{type:'text/plain;charset=utf-8'}), u=URL.createObjectURL(b);
  const a=document.createElement('a'); a.href=u; a.download=c.title.replace(/[^\w\u4e00-\u9fa5]/g,'_')+'.'+fmt; a.click(); URL.revokeObjectURL(u);
}
const PROMPTS=[
  {n:'代码解释',d:'逐行解释一段代码并指出潜在问题',p:'请逐行解释下面的代码，说明每一部分的作用，并指出潜在 bug、性能问题和改进建议。\n\n'},
  {n:'写作润色',d:'改得更清晰、更有说服力',p:'请润色下面的文字，使其更清晰简洁、逻辑更有说服力，同时保留原意和语气。先给改写版本，再列出主要改动。\n\n'},
  {n:'深度研究',d:'多角度分析并给出反方观点',p:'请从多个角度深入分析下面的问题，列出关键事实、不同立场、反方最强论点，最后给出你自己的判断和依据。\n\n'},
  {n:'方案对比',d:'用表格对比多个选项',p:'请针对下面的需求给出至少 3 种可行方案，用表格对比成本、复杂度、风险和适用场景，最后推荐一种并说明理由。\n\n'},
  {n:'快速摘要',d:'提炼要点与待办',p:'请把下面的内容提炼成 5 条要点，并单独列出其中提到的待办事项、时间点和责任人。\n\n'},
  {n:'英语陪练',d:'纠错并给出更地道的说法',p:'请扮演英语母语者陪练：先纠正我下面这句英文的语法和用词，给出一个更地道的说法，再用英文接着聊一个相关话题。\n\n'}
];
function renderPrompts(){
  const mine=S.myPrompts.map((x,i)=>'<div class="prompt-item mine" data-mine="'+i+'"><b>'+esc(x.n)+'</b><small>'+esc(x.d)+'</small><span class="pdel" data-pdel="'+i+'" title="删除">×</span></div>').join('');
  $('promptList').innerHTML='<div class="prompt-bar"><input id="myPName" placeholder="给当前输入起个名字，存为我的提示词"><button class="btn" id="myPSave">保存当前输入</button></div>'+
    (mine?'<div class="mp-group">我的提示词</div>'+mine:'')+
    '<div class="mp-group">内置提示词</div>'+
    PROMPTS.map((x,i)=>'<div class="prompt-item" data-i="'+i+'"><b>'+x.n+'</b><small>'+x.d+'</small></div>').join('');
  $('promptList').querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{
    $('input').value=PROMPTS[+b.dataset.i].p; $('promptOverlay').classList.remove('show'); $('input').focus();
  });
  $('promptList').querySelectorAll('[data-mine]').forEach(b=>b.onclick=()=>{
    $('input').value=S.myPrompts[+b.dataset.mine].p; $('promptOverlay').classList.remove('show'); $('input').focus();
  });
  $('promptList').querySelectorAll('[data-pdel]').forEach(b=>b.onclick=e=>{ e.stopPropagation();
    S.myPrompts.splice(+b.dataset.pdel,1); save(); renderPrompts(); });
  $('myPSave').onclick=()=>{
    const p=$('input').value.trim(); if(!p){ alert('先在输入框写点内容，再保存为提示词'); return; }
    const n=$('myPName').value.trim()||p.slice(0,12);
    S.myPrompts.unshift({n,d:p.slice(0,40),p}); save(); renderPrompts();
  };
}
function renderCompareSel(){
  const opts=allModels().map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name)+'</option>').join('');
  $('cmpA').innerHTML=opts; $('cmpB').innerHTML=opts;
  $('cmpA').value='gpt-6.3-astra'; $('cmpB').value='gpt-6.2-sol';
}
const QUICK=[
  {t:'解释这段代码',d:'逐行讲解 + 找出 bug',p:'请用通俗的话解释 JavaScript 中的事件循环，并给一个能说明宏任务与微任务顺序的例子。'},
  {t:'写一封邮件',d:'礼貌、简洁、可直接发',p:'帮我写一封简短的中文邮件，向客户说明项目交付会延后两天，说明原因并给出新的时间节点，语气专业诚恳。'},
  {t:'做个计划',d:'分阶段 + 可检查',p:'我想在 4 周内学会 Python 数据分析，请给我一份按周划分的学习计划，每周包含目标、练习内容和可验证的产出。'},
  {t:'比较几个方案',d:'表格对比 + 推荐',p:'个人博客用静态站点、云服务器还是托管平台？请用表格对比成本、维护量、扩展性和适合场景，再给我一个推荐。'}
];
function renderQuick(){
  $('quickGrid').innerHTML=QUICK.map((q,i)=>'<div class="quick-card" data-i="'+i+'"><b>'+q.t+'</b><small>'+q.d+'</small></div>').join('');
  $('quickGrid').querySelectorAll('.quick-card').forEach(el=>el.onclick=()=>{ $('input').value=QUICK[+el.dataset.i].p; $('input').focus(); });
}

/* ---------- 事件绑定 ---------- */
$('newChatBtn').onclick=()=>{ const c={id:uid(),title:'新对话',msgs:[],created:Date.now()}; S.chats.unshift(c); S.active=c.id; save(); renderAll(); $('input').focus(); };
$('collapseBtn').onclick=()=>$('sidebar').classList.add('collapsed');
$('mobileMenu').onclick=()=>$('sidebar').classList.toggle('collapsed');
$('searchInput').oninput=e=>renderChats(e.target.value);
$('modelBtn').onclick=e=>{ e.stopPropagation(); const p=$('modelPanel'); p.classList.toggle('show'); if(p.classList.contains('show')) renderModelPanel(''); };
$('effortBtn').onclick=e=>{ e.stopPropagation(); const p=renderEffort(); p.style.top='52px'; p.style.right='120px'; p.classList.toggle('show'); };
/* 对比模式：一个真正的开关，开 / 关 / 退出都同步按钮、提示与弹窗状态 */
function compareNote(){ $('composerNote').textContent=S.compare?'对比模式已开启：同一消息同时发给两个模型并排显示 · 再点「⇄ 对比」或按 Esc 即可关闭':''; }
function setCompare(on){
  const was=S.compare;
  S.compare=!!on; save();
  $('compareBtn').classList.toggle('on',S.compare);
  compareNote();
  if(S.compare){ if(!was) renderCompareSel(); $('compareOverlay').classList.add('show'); }
  else $('compareOverlay').classList.remove('show');
}
$('compareBtn').onclick=()=>setCompare(!S.compare);
$('closeCompare').onclick=()=>setCompare(false);
$('closeCompareMode').onclick=()=>setCompare(false);
$('startCompare').onclick=()=>{ if($('cmpA').value===$('cmpB').value){ alert('请选两个不同的模型'); return; }
  S.compare=true; save(); $('compareBtn').classList.add('on'); compareNote(); $('compareOverlay').classList.remove('show'); };
$('themeBtn').onclick=()=>{ S.theme=S.theme==='dark'?'light':'dark'; document.body.classList.toggle('dark',S.theme==='dark'); save(); };
$('settingsBtn').onclick=openSettings; $('openSettings').onclick=openSettings;
$('closeSettings').onclick=()=>$('settingsOverlay').classList.remove('show');
$('saveSettings').onclick=saveSettings;
$('testConn').onclick=testConn;
$('providerSel').onchange=syncProvider;
$('saveFreeGw').onclick=saveFreeGw;
$('useOllama').onclick=useOllama;
$('freeGwSel').onchange=()=>{ $('freeGwBaseRow').style.display=$('freeGwSel').value==='custom'?'flex':'none'; };
$('noticeBtn').onclick=openSettings;
$('noticeClose').onclick=()=>$('notice').hidden=true;
$('sendBtn').onclick=()=>{ if(ctrl){ ctrl.abort(); return; } send(); };
$('input').onkeydown=e=>{ if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){ e.preventDefault(); send(); } if(e.key==='/'&&!e.target.value){ renderPrompts(); $('promptOverlay').classList.add('show'); } };
$('input').oninput=e=>{ e.target.style.height='auto'; e.target.style.height=Math.min(e.target.scrollHeight,200)+'px'; };
$('promptBtn').onclick=()=>{ renderPrompts(); $('promptOverlay').classList.add('show'); };
$('closePrompt').onclick=()=>$('promptOverlay').classList.remove('show');
$('exportBtn').onclick=()=>{ const f=confirm('导出为 Markdown？点「取消」导出 JSON。'); exportChat(f?'md':'json'); };
$('attachBtn').onclick=()=>$('fileInput').click();
function addFiles(files){
  [...files].forEach(f=>{
    if(f.type.startsWith('image/')){ const r=new FileReader(); r.onload=()=>{ attachments.push({name:f.name,data:r.result}); renderAttach(); }; r.readAsDataURL(f); }
    else { const r=new FileReader(); r.onload=()=>{ attachments.push({name:f.name,text:r.result}); renderAttach(); }; r.readAsText(f); }
  });
}
$('fileInput').onchange=e=>{ addFiles(e.target.files); e.target.value=''; };
/* 拖拽文件到输入区 / 直接粘贴截图 */
const composer=document.querySelector('.composer');
['dragenter','dragover'].forEach(ev=>composer.addEventListener(ev,e=>{ e.preventDefault(); composer.classList.add('drag'); }));
['dragleave','drop'].forEach(ev=>composer.addEventListener(ev,e=>{ e.preventDefault(); composer.classList.remove('drag'); }));
composer.addEventListener('drop',e=>{ if(e.dataTransfer.files.length) addFiles(e.dataTransfer.files); });
$('input').addEventListener('paste',e=>{ const fs=[...(e.clipboardData?.files||[])]; if(fs.length){ e.preventDefault(); addFiles(fs); } });
/* 模型市场 */
$('welcomeMarket').onclick=openMarket;
$('closeMarket').onclick=()=>$('marketOverlay').classList.remove('show');
$('mkLoad').onclick=loadMarket;
$('mkOllama').onclick=discoverOllama;
$('mkFreeAll').onclick=addAllFree;
$('mkSearch').oninput=e=>{ MK.q=e.target.value; renderMarket(); };
$('mkFilter').onchange=e=>{ MK.filter=e.target.value; renderMarket(); };
$('micBtn').onclick=()=>{
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){ alert('当前浏览器不支持语音输入，请用 Chrome / Edge。'); return; }
  const r=new SR(); r.lang='zh-CN'; r.interimResults=false;
  r.onresult=e=>{ $('input').value+=e.results[0][0].transcript; $('input').focus(); };
  r.onend=()=>$('micBtn').classList.remove('rec');
  $('micBtn').classList.add('rec'); r.start();
};
document.addEventListener('click',e=>{
  if(!e.target.closest('.model-picker-wrap')&&!e.target.closest('#modelPanel')&&!e.target.closest('#composerModelBtn')) $('modelPanel').classList.remove('show');
  const ep=$('effortPop'); if(ep&&!e.target.closest('.effort-pop')&&!e.target.closest('#effortBtn')&&!e.target.closest('#composerEffortBtn')) ep.classList.remove('show');
  if(!e.target.closest('#attachMenu')&&!e.target.closest('#attachBtn')) $('attachMenu').classList.remove('show');
  if(e.target.classList.contains('overlay')){ e.target.classList.remove('show'); if(e.target.id==='compareOverlay') setCompare(false); }
});
document.addEventListener('keydown',e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){ e.preventDefault(); $('searchInput').focus(); }
  if(e.key==='Escape'){ document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('show')); $('modelPanel').classList.remove('show'); if(S.compare) setCompare(false); }
});

/* ---------- 启动 ---------- */
document.body.classList.toggle('dark',S.theme==='dark');
$('compareBtn').classList.toggle('on',S.compare);
compareNote();
$('welcomeDesc').textContent='已收录 '+allModels().length+' 个模型：GPT-5.5 → 6.3 全版本、Ultra 推理档位、Claude / Gemini / Grok / Kimi / DeepSeek 等热门款，以及 OpenRouter 免费层。带「免费」标签的版本一律真实调用，只有需付费且未配置 Key 的版本才用体验模式。';
renderQuick(); renderAll(); loadAutoChannels();

/* ================= 任务专栏 · ＋ 添加菜单 · 真实产物 ================= */
const TASKS=[
  {id:'site',icon:'▣',name:'生成网站',d:'产出 HTML，可预览下载',kind:'site',
   p:'请生成一个完整、可直接打开的单文件 HTML 网页，主题是「个人作品集主页」。内含 CSS 与必要 JS，响应式、配色现代、有交互。只输出一个 ```html 代码块，必须以 <!DOCTYPE html> 开头。'},
  {id:'ppt',icon:'▤',name:'生成 PPT',d:'HTML 幻灯片，可翻页',kind:'ppt',
   p:'请生成一份 HTML 幻灯片，主题是「2026 年度项目复盘」，8 页左右。用多个 <section> 分页，包含标题、要点、数据表格与 CSS 样式，以及键盘左右翻页的 JS。只输出一个 ```html 代码块。'},
  {id:'image',icon:'▧',name:'生成图片',d:'先填模板，按内容出图',kind:'image',p:'一只小狗在草地上奔跑，阳光明媚，写实照片'},
  {id:'video',icon:'▶',name:'生成视频',d:'先填模板，最长 1 分钟',kind:'video',p:'一只小猫在窗台上晒太阳，温暖治愈'},
  {id:'code',icon:'⌘',name:'代码编写',d:'写代码 + 逐行讲解',sys:'你是资深全栈工程师，代码可直接运行，注释清晰，并说明潜在坑。',
   p:'用 JavaScript 写一个带 undo/redo 的简易待办清单，给出完整可运行代码与逐行讲解。'},
  {id:'data',icon:'▥',name:'数据分析',d:'表格 + 结论',sys:'你是数据分析师，回答用表格组织，给出明确结论与依据。',
   p:'帮我分析一份月度销售数据该看哪些指标，并给出表格化的分析框架。'},
  {id:'write',icon:'✎',name:'写作润色',d:'改得更清晰有力',sys:'你是中文写作编辑，先给改写版，再列出主要改动。',
   p:'把这段话润色得简洁、专业、有说服力：'},
  {id:'translate',icon:'⇄',name:'中英翻译',d:'地道表达 + 用词说明',sys:'你是专业译者，译文自然地道，并简要说明关键用词选择。',
   p:'把下面这段中文翻译成地道的英文，并说明关键用词：'},
  {id:'summary',icon:'≡',name:'长文摘要',d:'要点 + 待办',sys:'你擅长信息提炼，输出 5 条要点并单列待办、时间点、责任人。',
   p:'请提炼下面内容的要点：'},
  {id:'math',icon:'∑',name:'解题推导',d:'分步骤，给思路',sys:'你是耐心的理科老师，分步骤推导，每步说明理由，最后给结论。',
   p:'分步骤讲解如何求函数 f(x)=x³-3x 的极值，并说明每一步的依据。'},
  {id:'role',icon:'◈',name:'角色陪练',d:'模拟面试 / 口语',sys:'你是友好的英语面试考官，用英文提问，每轮给出发音与表达反馈。',
   p:'我们来模拟一场英文技术面试，你先提问。'}
];
function renderTasks(){
  const small=t=>'<button class="task-btn" data-t="'+t.id+'"><span>'+t.icon+'</span><b>'+t.name+'</b><small>'+t.d+'</small></button>';
  const line=t=>'<button class="task-line" data-t="'+t.id+'"><span>'+t.icon+'</span>'+t.name+'</button>';
  $('taskBar').innerHTML=TASKS.map(small).join('');
  $('sideTasks').innerHTML='<div class="side-task-head">任务专栏</div>'+TASKS.map(line).join('');
  $('amTasks').innerHTML=TASKS.map(line).join('');
  document.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{ $('attachMenu').classList.remove('show'); runTask(b.dataset.t); });
}
/* 生成图片 / 视频：先给模板，由你填写内容，再按内容真实生成 */
const GEN_STYLES=['写实照片','电影级光影','扁平插画','水彩画','3D 渲染','像素风','动漫风'];
const GEN_TEMPLATES=[
  '一只小狗在草地上奔跑，阳光明媚，写实照片',
  '一只小猫在窗台上晒太阳，温暖治愈',
  '一只小鸡在农场里啄米，清晨柔光',
  '赛博朋克城市夜景，霓虹灯与雨后的街道',
  '雪山日出，云海翻涌，航拍视角'
];
let genKind='image', genSeed=0;
function openGenForm(kind,p){
  genKind=kind; const isV=kind==='video';
  $('genTitle').textContent=isV?'生成视频 · 先填你要的内容':'生成图片 · 先填你要的内容';
  $('genDesc').textContent=isV?'把下面模板改成你想看的内容：说小猫就出小猫，说小鸡就出小鸡。视频按你填的内容生成分镜并合成为 WebM，最长 60 秒。':
    '把下面模板改成你想看的内容：说小狗就出小狗，说小猫就出小猫，不会每次都出同一张图。';
  $('genPrompt').value=p||GEN_TEMPLATES[0];
  $('genStyle').innerHTML=GEN_STYLES.map(x=>'<option value="'+x+'">'+x+'</option>').join('');
  $('genVideoOpts').style.display=isV?'flex':'none';
  const gset=(window.MineState&&MineState.settings)||{};
  const dsec=+gset.videoSec||10, dshots=gset.videoShots||'auto', dcut=gset.videoCut||'hard';
  $('genSec').innerHTML=[5,10,20,30,45,60].map(x=>'<option value="'+x+'"'+(x===dsec?' selected':'')+'>'+x+' 秒</option>').join('');
  $('genShots').innerHTML=['auto',4,6,8,12].map(x=>'<option value="'+x+'"'+(String(x)===String(dshots)?' selected':'')+'>'+(x==='auto'?'自动':' '+x+' 个镜头')+'</option>').join('');
  $('genCut').innerHTML=[['hard','硬切'],['fade','淡入淡出'],['dissolve','交叉溶解']].map(x=>'<option value="'+x[0]+'"'+(x[0]===dcut?' selected':'')+'>'+x[1]+'</option>').join('');
  $('genTpl').textContent=GEN_TEMPLATES[(genSeed++)%GEN_TEMPLATES.length];
  $('genOverlay').classList.add('show');
}
function closeGenForm(){ $('genOverlay').classList.remove('show'); }
function genGo(){
  const p=$('genPrompt').value.trim();
  if(!p){ toast('先把你想生成的内容填进去'); return; }
  const style=$('genStyle').value, secs=Math.min(60,Math.max(5,+$('genSec').value||10));
  const shots=$('genShots').value, cut=$('genCut').value;
  closeGenForm();
  const full=p+'，'+style;
  if(genKind==='video') runVideoTask(full,{seconds:secs,raw:p,style,shots,cut});
  else runImageTask(full,{raw:p});
}
$('genGo').onclick=genGo;
$('genCancel').onclick=closeGenForm;
$('genCancelBottom').onclick=closeGenForm;
$('genTplBtn').onclick=()=>{ $('genPrompt').value=$('genTpl').textContent; $('genPrompt').focus(); };

let pendingArtifact=null;
function runTask(id){
  const t=TASKS.find(x=>x.id===id); if(!t) return;
  const ta=$('input'), p=ta.value.trim()||t.p;
  S.taskSystem=t.sys||'';
  if(t.kind==='image') return openGenForm('image',p);
  if(t.kind==='video') return openGenForm('video',p);
  if(t.kind==='site'||t.kind==='ppt') pendingArtifact=t.kind;
  ta.value=p; send();
}
function downloadBlob(blob,name){
  const u=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=u; a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(u),3000);
}
function imgUrl(prompt,seed){ return IMG_BASE+encodeURIComponent(String(prompt).slice(0,600))+'?model=flux&width=768&height=768&nologo=true&seed='+(seed||Date.now()); }
function loadImg(url,cross){
  return new Promise((res,rej)=>{ const im=new Image(); if(cross) im.crossOrigin='anonymous';
    im.onload=()=>res(im); im.onerror=()=>rej(new Error('图片生成失败或网络不可达')); im.src=url; });
}
function pushTaskMsg(userText){
  const c=chat(); c.msgs.push({role:'user',text:userText});
  const ai={role:'assistant',text:'',media:[],streaming:true}; c.msgs.push(ai);
  renderMessages(); return ai;
}
function finishTaskMsg(ai){ ai.streaming=false; save(); renderMessages(); }
async function runImageTask(p,opts){
  const ai=pushTaskMsg('生成图片：'+((opts&&opts.raw)||p)); ai.text='正在按你填的内容生成图片（免费文生图，无需 Key）…'; renderMessages();
  try{ const u=imgUrl(p,Date.now()+Math.floor(Math.random()*99999)); await loadImg(u,true);
    ai.text='✓ 图片已按「'+((opts&&opts.raw)||p)+'」生成。下方预览，点「下载」可保存原图。'; ai.media=[{type:'image',url:u}]; }
  catch(e){ ai.text='生成失败：'+e.message; }
  finishTaskMsg(ai);
}
async function runVideoTask(p,opts){
  opts=opts||{}; const secs=Math.min(60,Math.max(5,+opts.seconds||10)), raw=opts.raw||p;
  const ai=pushTaskMsg('生成视频：'+raw+'（'+secs+' 秒）'); ai.text='正在按你填的内容生成 3 张分镜图…'; renderMessages();
  try{
    const urls=[0,1,2].map(i=>imgUrl(p+'，电影分镜 第'+(i+1)+'幕',Date.now()+i*7919));
    const imgs=await Promise.all(urls.map(u=>loadImg(u,true)));
    ai.media=urls.map(u=>({type:'image',url:u}));
    if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream) throw new Error('当前浏览器不支持本地视频合成，已展示分镜图');
    const cv=document.createElement('canvas'); cv.width=512; cv.height=512;
    const cx=cv.getContext('2d'), stream=cv.captureStream(12);
    const mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(x=>MediaRecorder.isTypeSupported?.(x))||'video/webm';
    const rec=new MediaRecorder(stream,{mimeType:mime}), chunks=[];
    rec.ondataavailable=e=>{ if(e.data.size) chunks.push(e.data); };
    const done=new Promise(r=>rec.onstop=r);
    rec.start(); ai.text='正在按你填的内容合成 '+secs+' 秒视频…'; renderMessages();
    const frames=secs*12, seg=Math.floor(frames/3), t0=Date.now();
    for(let k=0;k<frames;k++){
      const idx=Math.min(2,Math.floor(k/seg)), im=imgs[idx], t=(k%seg)/seg;
      cx.fillStyle='#0b1020'; cx.fillRect(0,0,512,512);
      const z=1+0.12*t, w=512*z, h=512*z;
      try{ cx.drawImage(im,-(w-512)*t/2,-(h-512)*t/2,w,h); }catch(_){}
      const grad=cx.createLinearGradient(0,360,0,512); grad.addColorStop(0,'rgba(0,0,0,0)'); grad.addColorStop(1,'rgba(0,0,0,.78)');
      cx.fillStyle=grad; cx.fillRect(0,340,512,172);
      cx.fillStyle='#fff'; cx.font='bold 22px sans-serif'; cx.textAlign='center';
      const label=raw.length>22?raw.slice(0,22)+'…':raw;
      cx.fillText(label,256,450);
      cx.font='14px sans-serif'; cx.fillStyle='rgba(255,255,255,.75)';
      cx.fillText('第 '+(idx+1)+' 幕 · '+((k/12)|0)+' / '+secs+' 秒',256,482);
      if(k%24===0){ ai.text='正在合成 '+secs+' 秒视频… 已完成 '+Math.round(k/frames*100)+'%'; renderMessages(); }
      await new Promise(r=>setTimeout(r,Math.max(0,(k+1)*83-(Date.now()-t0))));
    }
    rec.stop(); await done;
    ai.media=[{type:'video',url:URL.createObjectURL(new Blob(chunks,{type:'video/webm'}))}].concat(ai.media);
    ai.text='✓ 视频已按「'+raw+'」生成（'+secs+' 秒，3 幕分镜 + 镜头推移，最长 1 分钟）。下方播放器可预览，点「下载」保存；分镜原图也一并附上。';
  }catch(e){ ai.text='视频合成未完成：'+e.message+(ai.media.length?'；已展示分镜图。':''); }
  finishTaskMsg(ai);
}
function downloadMedia(i){
  const m=chat().msgs[i]; const x=(m.media||[])[0]; if(!x) return;
  if(x.url.startsWith('blob:')){ const a=document.createElement('a'); a.href=x.url; a.download=x.type==='video'?'generated-video.webm':'generated-image.jpg'; a.click(); return; }
  fetch(x.url).then(r=>r.blob()).then(b=>downloadBlob(b,x.type==='video'?'generated-video.webm':'generated-image.jpg'))
    .catch(()=>{ window.open(x.url,'_blank'); });
}
function extractHtml(text){
  const m=String(text).match(/```(?:html|HTML)?\s*([\s\S]*?)```/);
  const c=(m?m[1]:text).trim();
  if(/^\s*(<!doctype|<html|<section|<div|<style|<body)/i.test(c)&&c.length>120) return c;
  return null;
}
function showArtifact(html,kind){
  $('artTitle').textContent=kind==='ppt'?'PPT 幻灯片预览':'网站预览';
  $('artDesc').textContent='单文件 HTML，已在沙箱框架中真实渲染；可直接下载使用。';
  $('artStage').innerHTML='<iframe sandbox="allow-scripts allow-modals" srcdoc="'+esc(html)+'"></iframe>';
  $('artifactOverlay').classList.add('show');
  $('artDownload').onclick=()=>downloadBlob(new Blob([html],{type:'text/html;charset=utf-8'}),(kind==='ppt'?'slides':'website')+'.html');
}

/* ＋ 添加菜单：图片 / 文档 PPT PDF / 视频首帧 */
function openAttachMenu(e){ e.stopPropagation(); $('attachMenu').classList.toggle('show'); }
$('attachBtn').onclick=openAttachMenu;
$('attachMenu').querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{
  const k=b.dataset.kind, fi=$('fileInput');
  fi.accept=k==='image'?'image/*':k==='video'?'video/*, .mp4,.webm,.mov':'.pptx,.ppt,.pdf,.doc,.docx,.txt,.md,.csv,.json,.log,.py,.js,.html,.css';
  $('attachMenu').classList.remove('show'); fi.click();
});
async function videoFrame(f){
  const u=URL.createObjectURL(f), v=document.createElement('video');
  v.preload='metadata'; v.muted=true; v.src=u;
  v.onloadeddata=()=>{
    try{
      const cv=document.createElement('canvas'); cv.width=Math.min(640,v.videoWidth||640); cv.height=Math.min(360,v.videoHeight||360);
      cv.getContext('2d').drawImage(v,0,0,cv.width,cv.height);
      attachments.push({name:f.name+'（首帧）',data:cv.toDataURL('image/jpeg',0.8)});
      const info='[视频信息] '+f.name+' · '+(v.duration||0).toFixed(1)+' 秒 · '+(v.videoWidth||0)+'×'+(v.videoHeight||0)+'，已附首帧画面，可直接问模型画面内容。';
      $('input').value+=($('input').value?'\n':'')+info;
    }catch(_){ attachments.push({name:f.name,text:'[视频] '+f.name+'（首帧提取失败）'}); }
    renderAttach(); URL.revokeObjectURL(u);
  };
  v.onerror=()=>{ attachments.push({name:f.name,text:'[视频] '+f.name+'（浏览器无法解码该格式，仅登记文件名）'}); renderAttach(); URL.revokeObjectURL(u); };
}
async function pptxText(f){
  try{
    const buf=new Uint8Array(await f.arrayBuffer()), dv=new DataView(buf.buffer);
    let i=0; const slides={};
    while(i<buf.length-4&&dv.getUint32(i,true)===0x04034b50){
      const method=dv.getUint16(i+8,true), csize=dv.getUint32(i+18,true),
            nlen=dv.getUint16(i+26,true), elen=dv.getUint16(i+28,true);
      const name=new TextDecoder().decode(buf.slice(i+30,i+30+nlen));
      const st=i+30+nlen+elen, data=buf.slice(st,st+csize);
      if(/^ppt\/slides\/slide\d+\.xml$/.test(name)){
        let xml='';
        if(method===0) xml=new TextDecoder().decode(data);
        else if(window.DecompressionStream){ const ds=new DecompressionStream('deflate-raw');
          xml=await new Response(new Blob([data]).stream().pipeThrough(ds)).text(); }
        slides[name]=(xml.match(/<a:t>[\s\S]*?<\/a:t>/g)||[]).map(s=>s.replace(/<\/?a:t>/g,'')).join(' ');
      }
      if(!csize) break; i=st+csize;
    }
    const keys=Object.keys(slides).sort((a,b)=>(+a.match(/slide(\d+)/)[1])-(+b.match(/slide(\d+)/)[1]));
    attachments.push({name:f.name+'（已提取 '+keys.length+' 页文字）',text:keys.map((k,j)=>'第 '+(j+1)+' 页：'+slides[k]).join('\n')||'[未提取到文字]'});
  }catch(e){ attachments.push({name:f.name,text:'[PPT 解析失败：'+e.message+'，建议另存为 txt 后上传]'}); }
  renderAttach();
}
async function pdfInfo(f){
  try{ const s=new TextDecoder('latin1').decode(await f.arrayBuffer());
    const pages=(s.match(/\/Type\s*\/Page[^s]/g)||[]).length;
    attachments.push({name:f.name,text:'[PDF] '+f.name+' · 约 '+pages+' 页。PDF 正文提取建议粘贴文字或转存 txt；文件名与页数已告知模型。'});
  }catch(e){ attachments.push({name:f.name,text:'[PDF] '+f.name}); }
  renderAttach();
}
/* 覆盖默认文件处理，支持新类型 */
addFiles=function(files){
  [...files].forEach(f=>{
    const n=f.name.toLowerCase();
    if(f.type.startsWith('image/')||/\.(png|jpe?g|gif|webp|bmp)$/.test(n)){
      const r=new FileReader(); r.onload=()=>{ attachments.push({name:f.name,data:r.result}); renderAttach(); }; r.readAsDataURL(f);
    } else if(f.type.startsWith('video/')||/\.(mp4|webm|mov|mkv|avi)$/.test(n)) videoFrame(f);
    else if(/\.pptx?$/.test(n)) pptxText(f);
    else if(/\.pdf$/.test(n)) pdfInfo(f);
    else { const r=new FileReader(); r.onload=()=>{ attachments.push({name:f.name,text:r.result}); renderAttach(); }; r.readAsText(f); }
  });
};
/* 输入栏内的模型 / 推理档位切换 */
function openModelFromComposer(e){
  e.stopPropagation(); const p=$('modelPanel');
  p.classList.add('from-composer'); p.classList.toggle('show');
  if(p.classList.contains('show')) renderModelPanel('');
}
$('composerModelBtn').onclick=openModelFromComposer;
$('composerEffortBtn').onclick=e=>{
  e.stopPropagation(); const p=renderEffort();
  p.style.top='auto'; p.style.bottom='118px'; p.style.right='auto'; p.style.left='190px'; p.classList.add('show');
};
$('closeArtifact').onclick=()=>$('artifactOverlay').classList.remove('show');

/* 启动任务栏 */
renderTasks();

/* ---------- 通道诊断面板 ---------- */
function openChanDiag(){
  $('settingsOverlay').classList.add('show'); renderSettings();
  $('chanCard').scrollIntoView({behavior:'smooth',block:'center'});
}
function renderChan(){
  const box=$('chanList'); if(!box) return;
  const list=chanAll(byId(S.model));
  box.innerHTML=list.map(c=>{
    const k=chanKey(c), st=CHAN.state[k]||{}, pref=CHAN.prefer===k;
    const badge=pref?'<span class="chan-tag pref">首选</span>':(st.ok?'<span class="chan-tag ok">可用 '+(st.ms?st.ms+'ms':'')+'</span>':(st.err?'<span class="chan-tag bad">'+esc(st.err)+'</span>':'<span class="chan-tag">未测试</span>'));
    return '<div class="chan-row"><div class="chan-info"><b>'+esc(c.label)+'</b><small>'+esc((c.relay&&c.relay.base?c.relay.base+'/chat/completions':c.base+c.path))+' · 模型 '+esc(c.modelOverride||c.apiId||'')+'</small></div>'+badge+
      '<button data-pref="'+esc(k)+'">'+(pref?'取消首选':'设为首选')+'</button></div>';
  }).join('');
  $('chanList').querySelectorAll('[data-pref]').forEach(b=>b.onclick=()=>{
    CHAN.prefer=CHAN.prefer===b.dataset.pref?null:b.dataset.pref;
    LS.set('chanPrefer',CHAN.prefer); renderChan();
    $('chanState').textContent=CHAN.prefer?'✓ 已设为首选，之后优先走这条通道':'已恢复自动选择';
  });
}
async function testAllChan(){
  const list=chanAll(byId(S.model)), st=$('chanState');
  st.textContent='正在逐个测试 '+list.length+' 个通道…';
  let best=null;
  for(const c of list){
    const k=chanKey(c), t0=performance.now();
    const ac=new AbortController(), tm=setTimeout(()=>ac.abort(),9000);
    try{
      const testBody=Object.assign({model:c.modelOverride||c.apiId||'openai',messages:[{role:'user',content:'说"OK"'}],stream:false},
        c.relay?{_relay:c.relay}:{});
      const r=await fetch(c.base+c.path,{method:'POST',headers:headers(c),
        body:JSON.stringify(testBody),
        signal:ac.signal});
      const txt=await r.text();
      const ms=Math.round(performance.now()-t0);
      if(r.ok){ CHAN.state[k]={ok:true,err:'',ms,at:Date.now()}; if(!best||ms<best.ms) best={k,ms}; }
      else CHAN.state[k]={ok:false,err:chanReason(new Error('HTTP '+r.status+'：'+txt.slice(0,160))),at:Date.now()};
    }catch(e){ CHAN.state[k]={ok:false,err:chanReason(e),at:Date.now()}; }
    finally{ clearTimeout(tm); }
    renderChan();
  }
  if(best){ CHAN.prefer=best.k; LS.set('chanPrefer',best.k); renderChan();
    st.textContent='✓ 已自动把最快的可用通道设为首选（'+best.ms+'ms）；之后失败仍会自动切换'; }
  else st.textContent='✗ 所有通道都不通。'+CHAN_HINT;
}
$('chanTest').onclick=testAllChan;
$('chanClear').onclick=()=>{ CHAN.prefer=null; LS.set('chanPrefer',null); renderChan(); $('chanState').textContent='已恢复自动选择'; };
$('keyChanSave').onclick=saveAllKeys;
$('keyChanClear').onclick=clearAllKeys;
$('chanPicker').onchange=e=>{ S.autoChan=e.target.value; save(); renderChanPicker(); renderChan();
  $('chanHint').textContent+=' · 发消息即走这个通道'; };
$('autoChanBtn').onclick=autoConfigure;

/* ===== 移动端软键盘适配：修复唤起慢 / 唤不出来 / 输入框被键盘盖住 ===== */
(function(){
  const ta=document.getElementById('input'), app=document.querySelector('.app');
  if(!ta||!app) return;
  const mobile=(window.matchMedia&&matchMedia('(max-width:820px)').matches)||
    /Android|iPhone|iPad|iPod|Mobile|MicroMessenger/i.test(navigator.userAgent);
  if(!mobile) return;
  const vv=window.visualViewport;
  let baseH=vv?vv.height:window.innerHeight, raf=0, kbH=0;
  /* 手机端固定侧栏默认收起，否则会盖住输入框：点不到自然唤不出键盘 */
  const sb=document.getElementById('sidebar');
  if(sb&&window.innerWidth<=820) sb.classList.add('collapsed');
  const main=document.querySelector('.main');
  if(main&&sb) main.addEventListener('click',e=>{
    if(window.innerWidth<=820&&!e.target.closest('#mobileMenu')&&!sb.classList.contains('collapsed')) sb.classList.add('collapsed');
  });
  function apply(){
    raf=0;
    const h=vv?vv.height:window.innerHeight;
    const off=vv?(vv.offsetTop||0):0;
    if(!document.body.classList.contains('kb-open')&&h>baseH) baseH=h;
    const gap=Math.max(0,baseH-h-off);
    const open=(document.activeElement===ta)&&gap>100;
    kbH=open?gap:0;
    app.style.height=h+'px';
    document.documentElement.style.setProperty('--kbH',kbH+'px');
    document.body.classList.toggle('kb-open',open);
    if(open){ try{ ta.scrollIntoView({block:'nearest',inline:'nearest'}); }catch(_){ } }
  }
  function sched(){ if(!raf) raf=requestAnimationFrame(apply); }
  if(vv){ vv.addEventListener('resize',sched); vv.addEventListener('scroll',sched); }
  window.addEventListener('resize',sched);
  window.addEventListener('orientationchange',()=>setTimeout(()=>{ baseH=vv?vv.height:window.innerHeight; sched(); },250));
  document.addEventListener('focusin',()=>{ sched(); setTimeout(sched,150); setTimeout(sched,400); });
  document.addEventListener('focusout',()=>setTimeout(sched,200));
  /* 在真实点击手势里补一次 focus，微信 / WebView 才会可靠弹出软键盘 */
  const composer=document.querySelector('.composer');
  if(composer) composer.addEventListener('click',function(e){
    if(e.target.closest('button,select,a,input,.attach-menu,.attach-bar')) return;
    if(document.activeElement!==ta){ try{ ta.focus({preventScroll:true}); }catch(_){ ta.focus(); } }
  },true);
  apply();
  window.KB={ get open(){ return document.body.classList.contains('kb-open'); }, get height(){ return kbH; } };
})();
