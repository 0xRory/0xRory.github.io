/**
 * English / Traditional Chinese toggle.
 *
 * Scope, deliberately: every [data-i18n] element's innerHTML is swapped.
 * The big pixel-display headlines (.hero__title, .section__title) are NOT
 * in that set — --ff-display (Pixelify Sans) is Latin-only with no CJK
 * fallback, so those stay as stylized English wordmarks in both languages,
 * the same way a brand logotype usually doesn't get re-set per locale.
 * Everything that actually carries information — nav, body copy, resume,
 * tags, case studies — is translated.
 *
 * Mechanism mirrors themeToggle() in ui.js: a data-lang attribute on
 * <html>, persisted to localStorage, restored on load. No routing, no
 * separate URLs — single canonical page, matching CLAUDE.md.
 */

const DICT = {
  'skip.work': { en: 'Skip to work', zh: '跳至作品區' },
  'nav.mark': { en: 'Rory — top of page', zh: 'Rory — 回到頂端' },
  'nav.story': { en: 'Story', zh: '故事' },
  'nav.work': { en: 'Work', zh: '作品' },
  'nav.resume': { en: 'Resume', zh: '履歷' },
  'nav.writing': { en: 'Writing', zh: '文章' },
  'nav.contact': { en: 'Contact', zh: '聯絡' },
  'nav.theme': { en: 'Switch colour theme', zh: '切換配色主題' },
  'nav.lang': { en: '中', zh: 'EN' },
  'nav.langAria': { en: 'Switch to Chinese', zh: 'Switch to English' },

  'hero.lede': {
    en: 'Senior full-stack engineer in Taichung, Taiwan, building systems since 2011. I now work on OFF GRID, a live-event ticketing platform: high concurrency, operations, front end and back end. AI and security are both in progress alongside it.',
    zh: '資深全端工程師，現居台灣台中，2011 年開始做系統。現在的工作是演出票務平台 OFF GRID，高併發、運維、前端到後端都做。AI 與資安也同時在進行。',
  },
  'hero.cat': { en: "Rory's cat in 3D — drag or use the arrow keys to turn it", zh: 'Rory 的 3D 貓咪：拖曳或用方向鍵轉動' },
  'hero.btnStory': { en: 'My story', zh: '我的故事' },
  'hero.btnWork': { en: '&gt; view work', zh: '&gt; 查看作品' },

  'story.c1.title': { en: 'Where it started: a hospital', zh: '起點：醫院裡的系統' },
  'story.c1.text': {
    en: 'I spent seven years at Kuang Tien General Hospital, working on its hospital information system (HIS), medical imaging (PACS) and claims systems, along with integrations and in-house tools. One of those tools moved blood-bag checks onto a phone: staff scan an ID badge and the bag’s barcode, and every hand-off gets confirmed. For the last two of those years I was also at Tunghai University, studying information engineering.',
    zh: '我在光田綜合醫院待了七年，處理醫療資訊系統（HIS）、醫療影像系統（PACS）和申報系統，也做系統整合與內部工具。其中一個，是把血袋核對搬到手機上：病服員掃識別證和血袋條碼，每一次交接都有確認。最後兩年，我同時在東海大學讀資訊工程研究所。',
  },
  'story.c2.title': { en: 'Leading a team, wiring up sensors', zh: '帶團隊，接感測器' },
  'story.c2.text': {
    en: 'At SHOESCONN I led a team of five. We built a Flutter app, set up ThingsBoard, and connected face-recognition thermometers and temperature and humidity sensors across school campuses. Before that I integrated air-quality data for Taiwan’s Environmental Protection Administration: 3 to 10 GB every day.',
    zh: '在協雲，我帶領五人團隊開發 Flutter App、建置 ThingsBoard，把人臉溫度機和溫濕度感測器整合進校園。更早之前，替環保署的空氣品質平台串接資料，每天進來 3 到 10 GB。',
  },
  'story.c3.title': { en: 'Onto the chain', zh: '走上鏈' },
  'story.c3.text': {
    en: 'Before that came Web3 and game backends, with USDT payments on ETH, Polygon and Tron. In 2023 I made my study notes public, wrote a series introducing Viem, and worked on CSBS, an open-source app for community tokens.',
    zh: '再往前，我寫 Web3 與遊戲後端，串接 ETH、Polygon 和 Tron 的 USDT 金流。2023 年，我把學習筆記公開，寫了介紹 Viem 的系列文章，也參與開源的社群代幣應用 CSBS。',
  },
  'story.c4.title': { en: 'OFF GRID, my work right now', zh: 'OFF GRID，我現在的工作' },
  'story.c4.text': {
    en: 'OFF GRID sells tickets for live events and fan clubs across Asia-Pacific, and it is my work at AceMeta Lab. I own two of its Go services: ticketing, from orders and seat maps to payments, and identity, from sign-in to wallets. I also work on its Next.js site and React Native app.',
    zh: 'OFF GRID 是亞太地區的演出與後援會票務平台，也是我在 AceMeta Lab 的工作。我負責兩個 Go 服務：票務服務處理訂單、選位和金流，身分服務處理登入與錢包。我也參與 Next.js 網站和 React Native App 開發。',
  },
  'story.can.title': { en: 'What I can take on', zh: '我能接手的事' },
  'story.can.load': { en: 'High concurrency', zh: '高併發' },
  'story.can.loadText': {
    en: 'Handled high concurrency and overselling at sale openings on OFF GRID by splitting services and databases; concurrency went from 100 to 1000.',
    zh: '處理 OFF GRID 開賣時的高併發與超賣：拆分業務與資料庫，併發量從 100 擴展到 1000。',
  },
  'story.can.ops': { en: 'Operations', zh: '運維' },
  'story.can.opsText': {
    en: 'Automated deployment, ECS security alerts and tracing faults through logs on OFF GRID; before that, Zabbix and Grafana on a system taking in 3 to 10 GB a day.',
    zh: '負責 OFF GRID 的自動部署、ECS 主機資安警報，以及從 log 追查問題；更早也用 Zabbix 和 Grafana 監控每天進來 3 到 10 GB 資料的系統。',
  },
  'story.can.full': { en: 'Full-stack', zh: '全端' },
  'story.can.fullText': {
    en: 'Go, Java, Node.js and Django behind, React and Next.js in front, plus the OFF GRID app in React Native, live on iOS and Android.',
    zh: '後端 Go、Java、Node.js、Django，前端 React、Next.js，也用 React Native 開發在雙平台上架的 OFF GRID App。',
  },
  'story.can.lead': { en: 'Leading', zh: '帶團隊' },
  'story.can.leadText': {
    en: 'Led a team of five at SHOESCONN, building a Flutter app and setting up the ThingsBoard IoT platform.',
    zh: '在協雲帶領五人團隊，開發 Flutter App，並建置 ThingsBoard 物聯網平台。',
  },
  'story.also': { en: 'Also in progress', zh: '同時進行中' },
  'story.sec.title': { en: 'Security', zh: '資安' },
  'story.sec.text': {
    en: 'I study phishing attacks and write them up, help DeFiHackLabs run co-learning sessions, and contribute to Unphishable, where anyone can practise spotting a scam for free.',
    zh: '我研究釣魚攻擊並寫成文章，協助 DeFiHackLabs 舉辦共學，也參與 Unphishable，讓任何人都能免費練習識破詐騙。',
  },
  'story.ai.title': { en: 'AI', zh: 'AI' },
  'story.ai.text': {
    en: 'I’m going deeper into AI engineering. Before this I took over maintenance and version updates for MAXO at Dandelion, in Django, React and Node.js, and moved its long reports onto an async queue. That job ended in September 2026.',
    zh: '我正在深化 AI 工程。先前在蒲公英接手 MAXO 的維護與版本更新，使用 Django、React 和 Node.js，並把長報告移到非同步佇列。這份工作已在 2026 年 9 月結束。',
  },

  'cat.all': { en: 'All', zh: '全部' },
  'cat.fullStack': { en: 'Full-stack', zh: '全端' },
  'cat.website': { en: 'Website', zh: '網站' },
  'cat.aiApp': { en: 'AI App', zh: 'AI 應用' },
  'cat.security': { en: 'Security', zh: '資安' },
  'cat.web3Dapp': { en: 'Web3 / DApp', zh: 'Web3 / DApp' },
  'cat.appIot': { en: 'App / IoT', zh: 'App / IoT' },
  'cat.commerceApp': { en: 'Commerce App', zh: '電商 App' },
  'cat.backend': { en: 'Backend', zh: '後端' },
  'cat.enterprise': { en: 'Enterprise', zh: '企業系統' },

  'work.label': { en: 'All work', zh: '全部作品' },
  'work.cta.viewCase': { en: 'view case &rarr;', zh: '查看案例 &rarr;' },
  'work.cta.visitSite': { en: 'visit site &nearr;', zh: '造訪網站 &nearr;' },

  'about.languagesHeading': { en: 'Languages', zh: '語言' },
  'about.frameworksHeading': { en: 'Frameworks', zh: '框架' },
  'about.aiToolsHeading': { en: 'AI Tools', zh: 'AI 工具' },
  'about.agentsLabel': { en: 'Agents', zh: '代理工具' },

  'resume.label': { en: 'History', zh: '經歷' },
  'resume.experienceHeading': { en: 'Experience', zh: '工作經驗' },
  'resume.educationHeading': { en: 'Education', zh: '學歷' },
  'resume.present': { en: 'Present', zh: '至今' },
  'resume.dandelion.text': {
    en: 'Took over maintenance and version updates for MAXO, an AI business &amp; marketing platform: async report generation, OCR model evaluation and better LLM cache hit rates.',
    zh: '接手 MAXO（AI 商業與行銷平台）的維護與版本更新：非同步報告產出、OCR 模型評估，並改善 LLM 快取命中率。',
  },
  'resume.acemeta.text': {
    en: 'OFF GRID ticketing platform: Go and RPC backend services, automated deployment, security alerts, and scaling concurrency from 100 to 1000.',
    zh: 'OFF GRID 票務平台：Go 與 RPC 後端服務、自動部署、資安警報處理，並將併發量從 100 擴展至 1000。',
  },
  'resume.yile.text': {
    en: 'Web3 and game backends. ETH / Polygon / Tron USDT payment rails.',
    zh: 'Web3 與遊戲後端開發，負責 ETH／Polygon／Tron USDT 金流串接。',
  },
  'resume.shoesconn.text': {
    en: 'Led a team of five building IoT web and mobile applications, with a Flutter app and the ThingsBoard platform.',
    zh: '協雲：帶領五人團隊開發 IoT 網站與行動應用，包含 Flutter App 與 ThingsBoard 平台建置。',
  },
  'resume.smartecare.text': {
    en: 'Research and system architecture for connected-care products.',
    zh: '負責遠距照護產品的研究與系統架構設計。',
  },
  'resume.kuangtien.text': {
    en: 'Hospital information system (HIS), medical imaging (PACS) and claims systems, plus integration and in-house tooling.',
    zh: '醫療資訊系統（HIS）、醫療影像系統（PACS）與申報系統，以及系統整合和內部工具建置。',
  },
  'resume.tunghai.text': { en: 'Institute of Information Engineering', zh: '資訊工程研究所' },
  'resume.lingtung.text': { en: 'Department of Information Management', zh: '資訊管理學系' },

  'writing.label': { en: 'Notes &amp; talks', zh: '筆記與分享' },
  'writing.unphishable.title': {
    en: 'Unphishable, the Phishing Experience Platform: Seeing Through Web3 Scams!',
    zh: '釣魚體驗平台 Unphishable：識破 Web3 詐騙陷阱！',
  },
  'writing.solidityCoLearning.title': {
    en: 'DeFiHackLabs x WTF Academy — Solidity 21-day co-learning',
    zh: 'DeFiHackLabs x WTF Academy — Solidity 21 天共學計畫',
  },
  'writing.phishingEvolution.title': {
    en: 'Exploring the Evolution of Phishing Attacks: From Web2 to Web3',
    zh: '探索釣魚攻擊的演變：從 Web2 到 Web3',
  },
  'writing.viem.title': { en: 'Introducing Viem', zh: 'Viem 介紹' },
  'writing.viem.source': { en: 'iThome Ironman', zh: 'iThome <span lang="zh-Hant-TW">鐵人賽</span>' },
  'writing.web2to3notes.title': {
    en: 'Web2 to Web3 Learning Notes',
    zh: 'Web2 to Web3 學習筆記',
  },
  'writing.solidityPlan.title': { en: 'Solidity Learning Plan', zh: 'Solidity 學習計畫' },

  'contact.label': { en: 'Get in touch', zh: '聯絡方式' },
  'contact.invite': {
    en: 'Need someone who can take it from front end to operations, or just want to talk? Write to me.',
    zh: '需要一個從前端做到運維都能接手的人，或只是想聊聊，都可以寫信給我。',
  },
  'contact.where': { en: 'Taichung, Taiwan', zh: '台灣．台中' },

  'footer.built': {
    en: '',
    zh: ''
  },

  // ── case studies ──────────────────────────────────────────────────

  'case.csbs.spec': {
    en: 'Community SBT Basket and Seal &mdash; a free, open-source SBT DApp that helps communities and multi-identity individuals issue and manage soulbound tokens tied to community events and activities.',
    zh: 'Community SBT Basket and Seal：一款免費開源的 SBT DApp，幫助社區和多重身份的個體來發行和管理分散於各個社區 Event、Activity 的靈魂綁定代幣（SBT）。',
  },
  'case.csbs.p2': {
    en: 'Core feature: batch-issuing SBTs and managing community-event participation.',
    zh: '主要實作：批次發放 SBT，以及社區活動的管理。',
  },
  'case.csbs.ref': { en: 'Reference:', zh: '可以參考：' },

  'case.ilolly.spec': {
    en: 'An IoT solution combining facial-recognition thermometers with temperature/humidity sensors, deployed across school campuses.',
    zh: '利用 IOT 人臉溫度機＋溫濕度傳感器整合在校園裡面。',
  },
  'case.ilolly.p2': {
    en: 'Stack: cloud servers, a message-buffer layer, an admin backend, a database, IoT devices, and a mobile app with push notifications.',
    zh: '施作技術：雲端伺服器＋中繼資料緩衝區＋後台＋資料庫＋IOT＋APP（推播通知）。',
  },
  'case.ilolly.p3': {
    en: 'The IoT middleware is built on the open-source <a href="https://thingsboard.io/docs/getting-started-guides/what-is-thingsboard/" target="_blank">thingsboard</a> platform.',
    zh: 'IOT 中台是使用 <a href="https://thingsboard.io/docs/getting-started-guides/what-is-thingsboard/" target="_blank">thingsboard</a> 開源軟體施作。',
  },
  'case.ilolly.fig1': { en: 'Flow architecture', zh: '流程架構' },

  'case.areadrop.p1': {
    en: "A Java/Android practice project modelled on Apple's AirDrop &mdash; hence the name AreaDrop.",
    zh: '主要是練習 Java 和 Android 並模仿 Apple Mac 的 AirDrop，所以功能名稱命名為 AreaDrop。',
  },
  'case.areadrop.p2': {
    en: "Configuring a device's IoT network is usually a hassle, so this sets it up straight from the phone, using WebSocket for transfer.",
    zh: '通常設定裝置 IOT 網路都非常麻煩，所以使用手機去設定！另外使用 WebSocket 來做傳輸。',
  },
  'case.areadrop.fig1': { en: 'Concept architecture', zh: '概念架構' },
  'case.areadrop.p3': { en: "Below: configuring the server network from the phone.", zh: '下列展示手機設定伺服器網路' },
  'case.areadrop.p4': { en: 'Below: cross-platform file transfer (phone &harr; computer).', zh: '下列展示跨平台傳輸檔案（手機、電腦）。' },

  'case.crazyg.fig1': { en: 'Screens', zh: '呈現畫面' },
  'case.crazyg.fig2': { en: 'Points redemption', zh: '點數兌換' },

  'case.airweb.p1': {
    en: "Visualised sensor data from Chunghwa Telecom's IoT smart-network platform for Taiwan's Environmental Protection Administration.",
    zh: '主要是串接中華電信 IoT 智慧聯網大平台之感測資料於環保署做呈現。',
  },
  'case.airweb.spec': {
    en: 'Joined the project in October 2018 to integrate IoT air-quality sensors.<br>Backend in Python with the Django framework.<br>NGINX serving the app via uWSGI, with a REST framework API layer.<br>Ops tooling: supervisor and Crontab.<br>Given the heavy daily data volume (3&ndash;10 GB), monitored server health and DB capacity with Zabbix, visualised in Grafana.',
    zh: '2018 年 10 月有機會合作串接 IOT 設備在做空氣污染資料介接。<br>主要使用 Python 為後端開發語言，使用 Django 來作為後端開發框架。<br>網頁伺服器使用：NGINX，與其串接使用 uWSGI，另外 API 建立框架使用 REST framework。<br>管理服務及排程工具：supervisor、Crontab<br>因每天資料量非常大 3G～10G，故使用監控軟體（ZABBIX）來監控伺服器狀況及 DB 容量，呈現則使用（Grafana）。',
  },
  'case.airweb.fig1': { en: 'System architecture', zh: '系統架構' },
  'case.airweb.time': { en: 'Oct 2018 &ndash; Mar 2019', zh: '2018 年 10 月－2019 年 3 月' },

  'case.bloodbank.p1': {
    en: 'Moved blood-bag verification onto mobile. Blood bags are time-sensitive, so this confirms each hand-off checkpoint during transport by phone &mdash; ward staff scan an ID badge plus the bag’s barcode to confirm pickup.',
    zh: '血袋核對手機化，血袋都是有時效性的，透過手機做血液傳送時關卡的確認，病服員使用『識別證』＋血袋條碼，確定寫待領取。',
  },
  'case.bloodbank.spec': {
    en: 'Packaged as a mobile app with Cordova.<br>Frontend: AngularJS 1.5.<br>Backend: ASP.NET MVC 5, LINQ, Dapper, C# 6.0.',
    zh: '主要使用 Cordova 將網頁包成 App<br>前端使用：AngularJS 1.5<br>後端使用：ASP.Net MVC 5、Linq、Dapper、C# 6.0',
  },
  'case.bloodbank.fig1': { en: 'Flow architecture', zh: '流程架構' },
  'case.bloodbank.fig2': { en: 'Login screen', zh: '登入畫面' },
  'case.bloodbank.fig3': { en: 'Cross-match form screen', zh: '合血單資訊畫面' },
  'case.bloodbank.fig4': { en: 'Cross-match confirmation screen', zh: '合血單確認畫面' },
  'case.bloodbank.time': { en: 'May 2017 &ndash; Jun 2017', zh: '2017 年 5 月－2017 年 6 月' },

  'case.maxo.spec': {
    en: 'MAXO is an AI business &amp; marketing operating system for small and mid-sized businesses &mdash; the product’s own positioning is &ldquo;<span lang="zh-Hant-TW">麥肯錫 + 4A 數位創意總監</span>&rdquo; (a virtual McKinsey plus a 4A digital creative director): a strategy module, a marketing-expert module, and a &ldquo;virtual Art Director&rdquo; for on-brand creative generation, all backed by an agent + LLM architecture.',
    zh: 'MAXO 是專為中小企業打造的 AI 商業與行銷作業系統——官方定位為「<span lang="zh-Hant-TW">麥肯錫 + 4A 數位創意總監</span>」：結合策略顧問模組、行銷專家模組，以及負責產出品牌一致創意內容的「虛擬藝術總監」，背後由 Agent + LLM 架構驅動。',
  },
  'case.maxo.p2': {
    en: 'Took over maintenance and version updates for the Django/DRF and Node.js backend, the React frontend and the admin console, over nine months at Dandelion (<span lang="zh-Hant-TW">蒲公英</span>). The platform routes requests across multiple LLM providers (OpenAI, Gemini) for cost and reliability, stores content and media on PostgreSQL and Google Cloud Storage, and deploys to GCP Cloud Run via Docker.',
    zh: '在蒲公英（<span lang="zh-Hant-TW">Dandelion</span>）任職的九個月間，接手維護與更新版本，範圍包含 Django/DRF 與 Node.js 後端、React 前端與後台管理介面。平台會依成本與穩定性將請求分派至多個 LLM 供應商（OpenAI、Gemini），內容與媒體儲存於 PostgreSQL 與 Google Cloud Storage，並透過 Docker 部署至 GCP Cloud Run。',
  },
  'case.maxo.p3': {
    en: "Later work focused on reliability and cost. Long report jobs used to hit Cloud Run's 15-minute wall and retry-storm; I moved generation onto an async Cloud Tasks worker queue with atomic progress reporting, per-subtask failure isolation, and cooperative cancellation, then extended the worker timeout to 30 minutes with a matching dispatch deadline. On cost, I found the system prompt's per-second timestamp was defeating provider-side prompt caching, fixed it to date-level granularity, and instrumented real cache-hit-rate logging across OpenAI, Anthropic and Gemini. I also evaluated self-hosted vision-language OCR models for document extraction &mdash; migrating from qwen3-vl-32b to chandra &mdash; and added per-page field extraction to cut data loss on long documents.",
    zh: '後期工作聚焦於穩定性與成本。長報告任務原本會撞上 Cloud Run 15 分鐘的執行上限而觸發重試風暴，我將報告產出改為非同步 Cloud Tasks worker 佇列，加入原子式進度回報、子任務失敗隔離與可取消機制，並將 worker timeout 延長至 30 分鐘並對齊 dispatch deadline。成本方面，我發現系統提示詞中的秒級時間戳會讓各家 LLM 供應商的 prompt caching 完全失效，改為日期級粒度後修正，並為 OpenAI、Anthropic、Gemini 加上實際快取命中率的記錄。我也評估了地端視覺語言 OCR 模型的文件擷取效果——將模型從 qwen3-vl-32b 遷移至 chandra，並加入逐頁欄位抽取以降低長文件的資料遺失。',
  },
  'case.maxo.p4': {
    en: 'Below: the AI advisor pipeline running a full health-check end-to-end &mdash; the async worker queue from above, live.',
    zh: '以下：AI 顧問團隊完整跑一次企業健檢報告產出流程——也就是上述非同步 worker 佇列的實際運作畫面。',
  },
  'case.maxo.fig1': { en: 'AI health-check report, in progress', zh: 'AI 企業健檢報告產出中' },
  'case.liveAt': { en: 'Live at:', zh: '官方網站：' },

  'case.unphishable.spec': {
    en: 'Unphishable is an interactive Web3 anti-phishing training platform &mdash; 30+ gamified challenges covering seed-phrase scams, malicious token approvals, fake airdrops, clipboard hijacking, and punycode look-alike domains, in English and Traditional/Simplified Chinese. Built as a public good: free for anyone to use.',
    zh: 'Unphishable 是一個互動式 Web3 反釣魚訓練平台——超過 30 個遊戲化關卡，涵蓋助記詞詐騙、惡意代幣授權、假空投、剪貼簿綁架、同形異義網域（punycode）等攻擊手法，支援英文與繁／簡體中文，並以公共財為定位，完全免費開放使用。',
  },
  'case.unphishable.p2': {
    en: 'Core team: <a href="https://github.com/DeFiHackLabs" target="_blank" rel="noopener">DeFiHackLabs</a>, ScamSniffer, and SlowMist, with support from the Ethereum Ecosystem Support Program. I contribute through DeFiHackLabs, the same Web3 security co-learning community behind the Solidity 21-day program listed under Writing.',
    zh: '核心團隊：<a href="https://github.com/DeFiHackLabs" target="_blank" rel="noopener">DeFiHackLabs</a>、ScamSniffer、SlowMist，並獲得 Ethereum Ecosystem Support Program 支持。我透過 DeFiHackLabs 參與貢獻——也就是「文章」區塊中 Solidity 21 天共學計畫背後的同一個 Web3 安全社群。',
  },
  'case.talk': { en: 'Talk:', zh: '議程影片：' },

  'case.offgrid.spec': {
    en: 'OFF GRID is a live-event and fan-club ticketing platform for the Asia-Pacific fan market &mdash; &ldquo;events that connect IRL&rdquo; &mdash; covering seat-map ticket sales, livestream tickets, fan-club membership and voting, and blockchain-recorded &ldquo;performance pass&rdquo; event financing.',
    zh: 'OFF GRID 是專為亞太粉絲市場打造的實體活動暨後援會售票平台——「events that connect IRL」——涵蓋選位購票、線上直播票、後援會會籍與投票，以及區塊鏈紀錄的「performance pass」活動募資機制。',
  },
  'case.offgrid.p2': {
    en: 'I own two of its Go backend services: the ticketing API (Hertz, JWT, Redis, MySQL/GORM) handling orders, seat maps and payments, and the identity service (Gin) covering Apple Sign-In, SMS one-time codes via Alibaba Cloud, and per-user custodial Ethereum wallet provisioning that backs the on-chain performance pass. I also contribute to the Next.js web platform shared by its global and China-market storefronts, and to the React Native app on iOS and Android.',
    zh: '我負責其中兩個 Go 後端服務：票務 API（Hertz、JWT、Redis、MySQL/GORM），處理訂單、選位與金流；以及身分服務（Gin），涵蓋 Apple 登入、透過阿里雲發送的簡訊驗證碼，以及為每位使用者建立代管以太坊錢包，作為鏈上 performance pass 的載體。我也參與 Next.js 網站平台的開發，同時支援其海外與中國兩個市場站點，並參與 iOS 與 Android 的 React Native App。',
  },
  'case.offgrid.load': {
    en: 'For sale openings, I split the services and separated their databases to handle high concurrency and prevent overselling.',
    zh: '針對開賣時的高併發與超賣，我拆分業務，也把資料庫分離。',
  },
  'case.offgrid.ops': {
    en: 'I also run its operations: automated deployment, security alerts on the ECS servers, and debugging from logs.',
    zh: '運維也由我負責：自動部署、ECS 主機的資安警報，以及從 log 除錯。',
  },
  'case.iosApp': { en: 'iOS app:', zh: 'iOS App：' },
  'case.androidApp': { en: 'Android app:', zh: 'Android App：' },
};

export function initI18n() {
  const root = document.documentElement;
  let stored = null;
  try { stored = localStorage.getItem('lang'); } catch { /* private mode */ }
  const lang = stored === 'zh' ? 'zh' : 'en'; // English is canonical/default
  apply(lang);

  const btn = document.querySelector('[data-lang-toggle]');
  if (!btn) return;

  btn.addEventListener('click', () => {
    const next = root.dataset.lang === 'zh' ? 'en' : 'zh';
    apply(next);
    try { localStorage.setItem('lang', next); } catch { /* ignore */ }
    // Fonts didn't change, but line lengths did — every ScrollTrigger's
    // start/end needs re-measuring the same way a font swap does.
    window.gsap?.core?.globals?.()?.ScrollTrigger?.refresh?.();
  });
}

function apply(lang) {
  const root = document.documentElement;
  root.dataset.lang = lang;
  root.lang = lang === 'zh' ? 'zh-Hant-TW' : 'en';

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const entry = DICT[el.dataset.i18n];
    if (!entry) { console.warn('i18n: missing key', el.dataset.i18n); return; }
    el.innerHTML = entry[lang];
  });

  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    const entry = DICT[el.dataset.i18nAria];
    if (!entry) { console.warn('i18n: missing aria key', el.dataset.i18nAria); return; }
    el.setAttribute('aria-label', entry[lang]);
  });

  const btn = document.querySelector('[data-lang-toggle]');
  if (btn) {
    btn.textContent = DICT['nav.lang'][lang];
    btn.setAttribute('aria-label', DICT['nav.langAria'][lang]);
  }
}
