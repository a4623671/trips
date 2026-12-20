/* 行程卡「介紹」資料（2026-12-11 查）
 * 卡片只多一行摘要，點開底部抽屜才看詳細。
 * 比對方式：行程項目標題（plan.json 的 t）含 match 裡任一字串，且港口相符。
 * 每筆資料都附來源與查詢日期；查不到的寫「查不到」，不要自己補。
 * map：有樓層地圖頁的地方，介紹抽屜上方放連結（u 網址、t 按鈕字、s 說明）
 * sections.kind：menu（菜名＋價格）、floors（樓層店家）、facts（兩欄資訊）、text（段落）
 */
(function (root) {
  var TAXFREE_NOTE = '2026/11/1 起日本免稅改成「退稅制」：結帳先付含稅價，最後離開日本時（這趟是石垣港）拿護照給海關機台確認，確認後再退稅；同一家店同一天未稅滿 ¥5,000 才能辦，收據上的東西要全部帶著。退款方式請問店家。';
  var TAXFREE_SRC = { t: '觀光廳 退稅制說明', u: 'https://www.mlit.go.jp/kankocho/tax-free/page01_000001_00021.html' };

  var LIST = [
    /* ================= 宮古島 ================= */
    {
      id: 'miyako-jinja', place: 'miyako', type: 'spot', match: ['宮古神社'],
      label: '景點介紹', sum: '宮古島總鎮守・紅瓦社殿・御朱印 ¥500・御守',
      sections: [
        { tab: '介紹', kind: 'text', p: [
          '相傳 1590 年創建，是宮古島的總鎮守。紅瓦社殿很有沖繩味，旁邊有像風獅爺的守護像。',
          '晴天從山丘上看得到伊良部大橋，停留 15–30 分鐘就夠。'
        ] },
        { tab: '資訊', kind: 'facts', rows: [
          ['御朱印', '社務所，約 9:00–17:00（另一說 16:30），¥500；祭典或婚禮時可能暫停'],
          ['地址', '宮古島市平良西里 5-1'],
          ['停車', '免費']
        ] },
        { tab: '御朱印', kind: 'menu', items: [
          { n: '御朱印（寫好的單張）', p: '¥500', note: '只有寫好的單張，回家自己貼進朱印帳；社務所有時沒人', img: 'goshuin' },
          { n: '御朱印帳', p: '¥1,500', note: '封面是紅瓦社殿，背面是狛シーサー（守護獅）；價格是 2022 年資料', img: 'goshuincho' }
        ], real: [
          { t: '宮古神社御朱印、御朱印帳實拍（ホトカミ網友照片）', u: 'https://hotokami.jp/area/okinawa/Hyatk/Hyatktr/Dktarp/144083/goshuins/' }
        ], tips: ['縮圖是其他神社的御朱印和朱印帳，讓你看大概的樣子；宮古神社本身的照片請點上面連結。', '社務所沒人時，御朱印和御守都買不到。'] },
        { tab: '御守', kind: 'menu', items: [
          { n: '家內安全、交通安全御守', p: '價格查不到', note: '在社務所買', img: 'omamori' },
          { n: '書包造型交通安全御守', p: '價格查不到', note: '粉紅色小書包，鑰匙圈大小（2024 年網友買過）' },
          { n: '貝殼造型結緣御守', p: '價格查不到', note: '宮古神社特有款' },
          { n: '交通安全貼紙（貼車上）', p: '價格查不到', note: '很多當地人貼在車上' },
          { n: '華の筒みくじ（花籤筒）', p: '價格查不到', note: '和風紙筒裡有籤和水引花，花可以當御守帶著' }
        ], real: [
          { t: '宮古神社書包御守實拍（Lemon8 網友貼文，2024-11）', u: 'https://www.lemon8-app.com/@trip_yu/7436700796454240824?region=jp' },
          { t: '宮古神社授與品實拍（ホトカミ網友照片）', u: 'https://hotokami.jp/area/okinawa/Hyatk/Hyatktr/Dktarp/144083/goods/' }
        ], tips: ['縮圖是其他神社的御守；宮古神社本身的御守照片請點上面連結，樣式與價格以現場為準。'] }
      ],
      src: [
        { t: 'JEEPE 宮古神社介紹（2026-11-06 更新）', u: 'https://www.jeepe.jp/zh_TW/articles/miyako-jinja-miyakojima-2305' },
        { t: 'おでかけスポット 宮古神社（2022-12-15，御朱印 ¥500、朱印帳 ¥1,500）', u: 'https://odekakespots.com/miyako-jinjya/' },
        { t: 'panipani 宮古神社（2026-12-11 查，朱印帳樣式、貝殼御守、交通安全貼紙）', u: 'https://panipani.jp/blog/miyako-shrine' },
        { t: 'Villa 離宮 華の筒みくじ（2025-01-06）', u: 'https://www.villa-rikyu.jp/news/291/' }
      ]
    },
    {
      id: 'miyako-kaikobo', place: 'miyako', type: 'shop', match: ['海工房'],
      label: '買什麼', sum: '宮古珊瑚、鯊魚牙飾品・海洋手環 ¥1,080',
      sections: [
        { tab: '買什麼', kind: 'menu', items: [
          { n: '海洋手環', p: '¥1,080' },
          { n: '珊瑚飾品', p: '¥1,080 起' },
          { n: '宮古鯊魚牙項鍊', p: '¥1,944 起' },
          { n: '貝殼項鍊', p: '¥4,320 起' },
          { n: '海玻璃作品', p: '¥7,560 起' },
          { n: '蜻蜓玉（とんぼ玉）手作體驗', p: '¥1,944', note: '約 15 分鐘，要預約' }
        ], tips: ['價格是舊稅率時期的資料，現場可能較高。也有自選天然石的手環。'] },
        { tab: '資訊', kind: 'facts', rows: [
          ['營業', '11:00–20:00，不定休'],
          ['地址', '宮古島市平良西里 160'],
          ['付款', '可刷卡'],
          ['停車', '3 台，免費']
        ] }
      ],
      src: [{ t: 'MAPPLE 海工房', u: 'https://www.mapple.net/spot/47000791/' }]
    },
    {
      id: 'miyako-gattsu', place: 'miyako', type: 'food', match: ['がっつ'],
      label: '營業時間', sum: '只開晚上 17:00 起・每週四公休',
      warn: '12/17 是週四，剛好公休；而且只開晚上，中午去不到。',
      sections: [
        { tab: '資訊', kind: 'facts', rows: [
          ['營業', '17:00–23:00（最後點餐 22:00）'],
          ['公休', '每週四'],
          ['預算', '晚餐平均約 ¥4,000'],
          ['地址', '宮古島市平良下里 760']
        ] },
        { tab: '點什麼', kind: 'menu', items: [
          { n: '內臟拼盤', ja: 'ホルモン盛り', img: 'horumon' },
          { n: '宮古牛五花', ja: '宮古牛カルビ', img: 'yakiniku' },
          { n: '石鍋拌飯', ja: '石焼ビビンバ', img: 'bibimbap' }
        ], tips: ['菜色是行程原有資料，官方網站查不到單品價格。'] }
      ],
      src: [{ t: 'Gurunavi 焼肉ホルモンがっつ 宮古島店', u: 'https://gurunavi.com/en/fc2u300/rst' }]
    },
    {
      id: 'miyako-daiwa', place: 'miyako', type: 'food', match: ['大和食堂'],
      label: '推薦點餐', sum: '1969 年的老食堂・宮古麵 ¥700・只收現金',
      sections: [
        { tab: '點什麼', kind: 'menu', items: [
          { n: '宮古麵（大）', ja: '宮古そば', p: '¥700', note: '2026 年食記照片', img: 'miyakosoba' },
          { n: '排骨麵', ja: 'ソーキそば', p: '¥750', note: 'Retty 口碑，較舊', img: 'soki' },
          { n: '青菜麵', ja: '野菜そば', p: '¥800', note: '2026 年食記照片' },
          { n: '豬排丼', ja: 'カツ丼', p: '¥850', note: '2026 年食記照片', img: 'katsudon' },
          { n: '豬排咖哩', ja: 'カツカレー', p: '¥850', note: '2026 年食記照片' }
        ], tips: ['價格來自網友照片和口碑，不是官方菜單，現場可能不同。', 'Tabelog 午餐預算每人 ¥999 以內。'] },
        { tab: '資訊', kind: 'facts', rows: [
          ['營業', '10:00–15:30、17:15–18:30'],
          ['公休', '週二（12/17 週四有開）'],
          ['付款', '只收現金，不能刷卡、電子錢包、QR'],
          ['座位', '28 席，有和室座位；不能預約，一個人來要併桌'],
          ['地址', '宮古島市平良西里 819-3'],
          ['停車', '店旁約 10 台']
        ] }
      ],
      src: [
        { t: 'Tabelog 大和食堂（營業時間 2026-11 更新）', u: 'https://tabelog.com/okinawa/A4705/A470503/47000267/' },
        { t: 'Retty 大和食堂（口碑）', u: 'https://retty.me/restaurant/100000022452/' }
      ]
    },
    {
      id: 'miyako-sunset', place: 'miyako', type: 'spot', match: ['Sunset Beach', 'サンセットビーチ', '日落海灘'],
      label: '景點介紹', sum: '朝西的人工海灘・有廁所淋浴・離平良港車程 5 分',
      sections: [
        { tab: '介紹', kind: 'text', p: [
          '宮古島市管理的人工海灘，面向西邊，以夕陽出名。',
          '游泳期是 7/1–10/31，12 月不是游泳期、沒有救生員，散步拍照就好。'
        ] },
        { tab: '設施', kind: 'facts', rows: [
          ['廁所', '有'],
          ['淋浴', '有'],
          ['更衣室', '有，輪椅可用'],
          ['停車', '免費'],
          ['交通', '平良港開車約 5 分，市區約 10 分'],
          ['地址', '宮古島市平良久貝']
        ] }
      ],
      src: [{ t: 'surf-life 宮古サンセットビーチ', u: 'https://www.surf-life.blue/beach/okinawa/724/' }]
    },
    {
      id: 'miyako-irabu', place: 'miyako', type: 'spot', match: ['伊良部大橋'],
      label: '景點介紹', sum: '3,540m・日本最長的免費通行橋',
      sections: [
        { tab: '介紹', kind: 'text', p: [
          '全長 3,540 公尺，是日本最長的免費通行橋，坐車經過就能看海。來回約 1 小時，雨天也能去。'
        ] }
      ],
      src: [{ t: '站內三港攻略（GLTJP）', u: 'guide.html' }]
    },
    {
      id: 'miyako-donki', place: 'miyako', type: 'shop', match: ['宮古島店（ドン', 'ドン・キホーテ宮古', '唐吉訶德 宮古'],
      label: '買什麼', sum: '8:00–翌 2:00・雪鹽製品、芒果甜點、藥妝',
      sections: [
        { tab: '資訊', kind: 'facts', rows: [
          ['營業', '8:00–翌 2:00，全年營業'],
          ['地址', '宮古島市平良西里 1283'],
          ['宮古特產', '雪鹽（雪塩）製品、芒果甜點'],
          ['其他', '藥妝、零食、日用品'],
          ['退稅', TAXFREE_NOTE]
        ] }
      ],
      src: [
        { t: 'LIVE JAPAN 唐吉訶德宮古島店', u: 'https://livejapan.com/en/in-tokyo/in-pref-other/in-pref-okinawa/spot-lj0131468' },
        { t: 'NAVITIME 沖縄のドン・キホーテ', u: 'https://www.navitime.co.jp/category/0206006002/47/' },
        TAXFREE_SRC
      ]
    },

    /* ================= 那霸 ================= */
    {
      id: 'naha-tomari', place: 'naha', type: 'food', match: ['泊いゆまち', '泊港漁市場'],
      label: '店家與價格', sum: '2 家內用丼飯店・生鮪魚丼 ¥1,408 起・22 家鮮魚店',
      sections: [
        { tab: 'みーかがん', kind: 'menu', items: [
          { n: '生鮪魚丼', ja: '生まぐろ丼', p: '¥1,408', note: '第一次來點這個', img: 'maguro' },
          { n: '至福鮪魚丼', ja: '至福のまぐろ丼', p: '¥2,178' },
          { n: '特上本鮪丼', ja: '特上！本まぐろ丼', p: '¥3,278' },
          { n: '海鮮丼', p: '¥1,738', img: 'kaisen' },
          { n: '特上海鮮丼', p: '¥3,278' },
          { n: '生鮭魚丼', ja: '生サーモン丼', p: '¥1,408' },
          { n: '生鮭魚鮭魚卵丼', ja: '生サーモンいくら丼', p: '¥2,178', img: 'ikura' },
          { n: '特上生鮭魚丼', p: '¥3,278' },
          { n: '鰻魚丼', ja: 'うなぎ丼', p: '¥1,738', img: 'unadon' },
          { n: '松葉蟹湯', ja: 'ずわいがに汁', p: '¥2,178' },
          { n: '白飯／味噌湯', p: '¥330／¥165' }
        ], tips: ['店名：まぐろ屋 みーかがん 泊いとまん店，2024 年 12 月開的二號店。', '9:00–16:00，最後點餐 15:00；櫃台外帶賣到 17:00。官網沒寫公休日。', '官網價格，含稅；有 Orion 啤酒和清酒。'] },
        { tab: 'まぐろや本舗', kind: 'menu', items: [
          { n: '鮪魚丼、海鮮丼', note: '近期價格查不到；Tabelog 食記 2019 年每人 ¥1,000 內、2021 年 ¥1,000–1,999', img: 'maguro' },
          { n: '赤身、醬漬鮪魚、蔥花鮪魚', ja: '赤身・づけ・ネギトロ', note: '2023 年食記提到，價格查不到' },
          { n: '湯二選一', ja: 'アラ汁／アーサ汁', note: '魚骨湯或石蓴湯' }
        ], tips: ['點餐要先付錢（舊食記）。', '營業時間各來源不一致：Tabelog 寫 6:00–18:00、週一公休。12/18 是週五，應該有開，賣完就收。'] },
        { tab: '鮮魚店', kind: 'floors', floors: [
          { f: '鮮魚', g: [
            ['鮮魚店（官網名單）', '中真水産、マルイシ水産、大国海産、坂下水産、三高水産、マルサン、海人市場、沖縄中央魚類、丸六水産、かねい沖縄、茂水産、宮里鮮魚、マルチ商店、中村鮮魚、沖興水産食品、徳嶺水産、西崎水産、マルカ水産、魚しげ、沖縄海鮮問屋、かねは水産'],
            ['鮪魚專門', 'まぐろ屋本舗（另有內用丼飯店）'],
            ['其他', '売店']
          ] }
        ], tips: ['官網只列店名，沒寫各家招牌和價格（查不到），以現場標價為準。', '有鮪魚和海蘊（もずく）專門店；買了可在場內內用區吃。'] },
        { tab: '資訊', kind: 'facts', rows: [
          ['營業', '6:00–18:00（官網；各店不同，有的賣完就收）'],
          ['預算', 'Tabelog 每人約 ¥1,000–1,999'],
          ['用餐', '場內有內用區'],
          ['地址', '那霸市港町 1-1-18（泊港附近）']
        ] }
      ],
      src: [
        { t: '泊いゆまち 官方店家名單', u: 'https://www.tomariiyumachi.com/shop.html' },
        { t: 'まぐろ屋 みーかがん 泊いとまん店 官網', u: 'https://maguroya-miikagan.com/tomari_iyumachi/' },
        { t: 'Tabelog まぐろ屋本舗', u: 'https://ssl.tabelog.com/en/okinawa/A4701/A470101/47017447/dtlrvwlst' },
        { t: 'Tabelog 泊いゆまち', u: 'https://tabelog.com/en/okinawa/A4701/A470101/47010966/' },
        { t: 'ちゅらとく 泊いゆまち', u: 'https://www.churatoku.net/info/0000262.aspx' },
        { t: 'good-okinawa 鮪魚丼食記', u: 'https://www.good-okinawa.com/tomari-iyumachi/' }
      ]
    },
    {
      id: 'naha-parco', place: 'naha', type: 'mall', match: ['PARCO CITY', 'パルコシティ'],
      label: '樓層導覽', sum: '1–3F 全部店家可依分類篩選・退稅 1F・ATM',
      map: { u: 'parco.html', t: '開樓層地圖', s: '圖上看每家店在哪，分類找店，免稅櫃台在 1F 綠區' },
      card: [
        ['退稅', '1F 綠區免稅櫃台（GLOBAL TAX FREE），10:00–22:00，限購買當天辦，要帶護照；部分店家可在店內直接辦。結帳先付含稅價。'],
        ['海關確認', '12/19 石垣港上船前（日本最後一港），用港口免稅機台刷護照給海關確認，之後店家才退款；機台在石垣港國際碼頭航廈，旁邊就是海關確認處。收據上的東西要全部帶著，少一件整張不退。']
      ],
      sections: [
        { tab: '樓層', kind: 'floors', filter: true, cats: ['吃喝', '超市伴手禮', '藥妝美妝', '服飾配件', '珠寶鐘錶', '眼鏡', '電器手機', '生活雜貨', '玩具動漫', '母嬰兒童', '服務設施'], floors: [
          { f: '1F', g: [
            ['吃喝', 'ちいかわレストラン（吉伊卡哇餐廳）、ブルーシール（Blue Seal 冰淇淋）、丸亀製麺、大阪王将、ケンタッキー（肯德基）、Soup Stock Tokyo、築地銀だこ、ミスタードーナツ、HAPPY BOWLS、ピッピのおにぎりセンター、PIER\'S BAKERY、アンティ・アンズ（椒鹽脆餅）、しゃぶしゃぶ美山、旬果屋フルーツスタンド、LITTLE MERMAID（麵包）、Ameri'],
            ['超市伴手禮', 'サンエー食品館（超市）、沖縄宝島、カルディコーヒーファーム、久世福商店、ルピシア（茶葉）、杉養蜂園（蜂蜜）、プーゾ＆檸檬とスパイス、OKINAWA CERRADO COFFEE BeansStore'],
            ['藥妝美妝', 'マツモトキヨシ（松本清）、サンエー化粧品コーナー、SuiSavon 首里石鹸、ハウス オブ ローゼ、POLA THE BEAUTY、漢方みず堂薬局'],
            ['服飾配件', 'P.R.S カトレアサックス'],
            ['珠寶鐘錶', 'アイプリモ、ESTELLE LUXURY、BIJOUPIKO、山城時計店、ストーンマーケット、LUNA EARTH'],
            ['電器手機', 'エディオン（家電）、ゲオモバイル（二手手機）、スマートクール（手機維修）'],
            ['生活雜貨', 'ハンズ、3COINS＋plus、サンキューマート、Thingsly、studio CLIP、JACKY select、Measis、ペットショップ ワンラブ（寵物）'],
            ['玩具動漫', 'ガシャポンバンダイオフィシャルショップ（扭蛋）、キャラトラステーション（含 POP-UP STORE）'],
            ['服務設施', 'GLOBAL TAX FREE（退稅）、サンエーパルコシティチャンスセンター、浦添パルコシティ郵便局、F PREMIUM-PLAZA、クイックウォッシュ（洗衣）、フラワーショップ はなまさ（花店）、ラフィネ（按摩）、Lounge-T、TUTU wedding produce、琉球アスティーダ×ReCORE 鍼灸接骨院']
          ] },
          { f: '2F', g: [
            ['吃喝', '一風堂、A&W、タコライスcafé きじむなぁ（塔可飯）、ステーキハウス88Jr.（牛排）、仙台牛たん物語（牛舌）、鳥と卵の専門店 鳥玉、博多めんたい やまや食堂、麦とろヘルシー村、オ肉ヤ YOSHIMI、極味や（漢堡排）、GODIVA、Lindt Chocolat Boutique ＆ Café、サーティワン（31 冰淇淋）、タリーズ（塔利咖啡）、サンマルクカフェ、珈琲待夢、Sucre'],
            ['藥妝美妝', 'SABON、ALBION DRESSER、コスメテリア、Esthe Pro Labo'],
            ['服飾配件', 'ZARA、H&M、ジーユー（GU）、URBAN RESEARCH DOORS、SENSE OF PLACE、FREAK\'S STORE、niko and ...、BAYFLOW、THE NORTH FACE／HELLY HANSEN、ムラサキスポーツ、atmos、ABC-MART、Dr.Martens／OKI★ROCK、LEVI\'S® STORE、Calvin Klein、A|X ARMANI EXCHANGE、ポロ ラルフ ローレン、COACH、MICHAEL KORS、SAC\'S BAR（包包）、サンエー衣料館、MOUSSY、SLY、２３区、GRACE CONTINENTAL、CHELSEA New York、anySiS、EPOCHGATE、intimissimi、PEACH JOHN、AIMER、SHOETELIER、MEDOC、RANDA、RE:ALLY、SORA、WHITECLOSET、VIS／ROPÉ PICNIC、BIBI\'S BOUTIQUE、Chocolate Jesus、HUF、POTR、\'47 OKINAWA、AVO.HANDMADE、WONDER CUBE'],
            ['珠寶鐘錶', 'SWAROVSKI、Pandora、4℃、THE KISS、festaria VOYAGE、銀座ダイヤモンドシライシ／エクセルコダイヤモンド、Gready Brilliant'],
            ['眼鏡', 'OWNDAYS、PARIS MIKI、Lunetterie'],
            ['電器手機', 'docomo howlive Urasoe'],
            ['生活雜貨', 'Francfranc、PLAZA ライフスタイルストア、STARRY HOME、フルーツギャザリング、マイまくら（枕頭）'],
            ['母嬰兒童', 'アカチャンホンポ（阿卡將）'],
            ['服務設施', 'ヘアカラー専門店 fufu／fufu+、Bianca、ママのリフォーム（修改衣服）']
          ] },
          { f: '3F', g: [
            ['吃喝', '叙々苑（燒肉）、廻転寿司まぐろ問屋やざえもん、THE PLATINUM（自助餐）、かつ乃屋（豬排）、和風亭、博多天ぷら たかお、月島もんじゃ くうや、ピッツェリア マリノ、北海道キッチン YOSHIMI、PANDA EXPRESS、ゴンチャ（貢茶）、nana\'s green tea、スターバックス（星巴克）、無印良品（餐飲）'],
            ['超市伴手禮', 'シーサーのおみやげやさん'],
            ['服飾配件', 'ユニクロ、GLOBAL WORK、WEGO、コムサイズム、2nd STREET（二手）、OSHMAN\'S、ABC-MART GRANDSTAGE、crocs、SKECHERS、shoes shop MATSUMOTO／REGAL SHOES、SUIT SELECT、DIFFERENCE、aimerfeel、HUND RED JAPAN、illusie300、F.O.Store、GORGE、JAY AMAMI、Top of the hill、NANTENuraraka、LOVETOXIC、RETRO GIRL、MARKEY\'S'],
            ['眼鏡', 'JINS'],
            ['電器手機', 'au Style、ドコモショップ、ソフトバンク／ワイモバイル、楽天モバイル'],
            ['生活雜貨', '無印良品、DAISO（大創）、Standard Products、HMV&BOOKS（書店）、ヴィレッジヴァンガード、サーモス ストア（膳魔師）、島村楽器、Style、PETI＆HEIM、Re:MAKE'],
            ['玩具動漫', 'POP MART、レゴ®ストア、バンダイナムコ オフィシャルショップ、サンエー Nintendo Area、どんぐり共和国（吉卜力）、カプセルトイ専門店 オトナモ（扭蛋）、シルバニアファミリー森のお家／マスターピース、にしむらゆうじ購買部、Hobby shop G-SouL'],
            ['母嬰兒童', 'MIKI HOUSE、petit main、BeBe Petits Pois Vert、BABYDOLL、Nuna Baby Okinawa、Hare no hi、Ludic Park'],
            ['服務設施', 'ローソン（便利商店）、ユナイテッドシネマ（電影院）、namco（遊樂場）、スタジオアリス（兒童照相）、中央コンタクト、うみそら眼科、ALBA 歯科、銀座グラティア・ラココ、スーモカウンター、ほけんの110番、浦添市子育て支援センター てぃんさぐ、ネイス体操教室、ベビーパーク／トイズアカデミー']
          ] },
          { f: '4F', g: [
            ['服務設施', '停車場、洗車（官網 4F 沒有列店家）']
          ] }
        ], tips: ['店名照官方樓層導覽全部列出；官網只分「流行、生活雜貨、美食、服務」四類，這裡的細分類和括號中文是我整理的。', '同一家店官網列在兩類的（像無印良品），這裡兩邊都放。'] },
        { tab: '設施', kind: 'facts', rows: [
          ['退稅', '1F 綠區（Green Zone）免稅櫃台，10:00–22:00，官方寫限購買當天辦理；部分店家可在店內辦，各店辦理地點看官網店家頁'],
          ['置物櫃', '橘、綠、藍三區都有（官網沒寫樓層）'],
          ['廁所', '1F–4F 各處'],
          ['哺乳室', '橘、綠、藍三區'],
          ['ATM', '1F 橘區、綠區；3F 橘區 Lawson 裡面。海外卡 ATM 在橘區、綠區和 Lawson'],
          ['換外幣', '橘區有外幣兌換機'],
          ['服務台', '1F 橘區，9:00–22:00，可借嬰兒車、輪椅，電話 098-871-1120'],
          ['Wi-Fi', '免費「PARCOCITY_Free_Wi-Fi」，要用 email 或社群帳號登入，有中文介面'],
          ['頂樓', '綠區頂樓展望台，可看西海岸夕陽（天候不佳會關）'],
          ['退稅制', TAXFREE_NOTE]
        ] },
        { tab: '時間交通', kind: 'facts', rows: [
          ['全館', '10:00–22:00'],
          ['提早開', '1F サンエー食品館、3F 星巴克 9:00–23:00；1F エディオン、マツキヨ、ハンズ 9:00–22:00'],
          ['餐飲', '1F Food Terrace、2F 美食廣場 10:00–22:00；3F 餐廳街 11:00–22:00'],
          ['地址', '浦添市西洲 3-1-1'],
          ['交通', '那霸機場開車約 15 分；公車官網只有時刻表圖片，沒有站名文字'],
          ['停車', '約 4,000 台，免費']
        ] }
      ],
      src: [
        { t: 'PARCO CITY 官方樓層導覽', u: 'https://www.parcocity.jp/floorguide/index.html' },
        { t: 'PARCO CITY 官方設施頁', u: 'https://www.parcocity.jp/facilities/' },
        { t: 'PARCO CITY 官方交通頁', u: 'https://www.parcocity.jp/access/index.html' },
        TAXFREE_SRC,
        { t: '觀光廳 旅客常見問題（海外出發郵輪在日本最後一港辦，2026-12-11 查）', u: 'https://www.mlit.go.jp/kankocho/tax-free/page01_000001_00023.html' }
      ]
    },
    {
      id: 'naha-potama', place: 'naha', type: 'food', match: ['ポークたまご', 'ポーたま', '豬肉蛋飯糰'],
      label: '推薦點餐', sum: '基本款 ¥450・苦瓜天婦羅等特製款 ¥750',
      sections: [
        { tab: '點什麼', kind: 'menu', items: [
          { n: '基本款午餐肉蛋飯糰', ja: 'ポーたま', p: '¥450', note: '第一次吃先點這個', img: 'onigiri' },
          { n: '油味噌、高菜、明太子美乃滋、鮪魚美乃滋等', ja: '油みそ・高菜・明太マヨ・ツナマヨ', p: '¥550' },
          { n: '炸蝦塔塔', ja: 'エビタル', p: '¥750' },
          { n: '苦瓜天婦羅', ja: 'ゴーヤの天ぷら', p: '¥750' },
          { n: '厚炸島豆腐＋油味噌', ja: '島豆腐の厚揚げ油みそ', p: '¥750' },
          { n: '炸沖繩鯉魚', ja: 'グルクン揚げ', p: '¥850', note: '牧志店頁面列為限定' },
          { n: '黑糖燉軟骨排骨', ja: '軟骨ソーキ黒糖煮', p: '¥900', note: '牧志店限定' },
          { n: '海蘊湯', ja: 'もずくスープ', p: '¥350' },
          { n: '迷你沖繩麵', ja: 'ミニ沖縄そば', p: '¥400' }
        ], tips: ['價格來自官方網路菜單 PDF（沒標日期）。', '行程寫的「炸蝦」就是炸蝦塔塔（エビタル）。', '店內可內用，也有賣 Orion 啤酒。'] },
        { tab: '資訊', kind: 'facts', rows: [
          ['營業', '7:00–20:00，全年營業'],
          ['地址', '那霸市松尾 2-8-35'],
          ['電話', '098-867-9550']
        ] }
      ],
      src: [
        { t: 'ポーたま 牧志市場店 官方頁', u: 'https://porktamago.com/shop/001-mks/' },
        { t: 'ポーたま 官方菜單 PDF', u: 'https://porktamago.com/pdf/251006_PTO_webmenu.pdf' }
      ]
    },
    {
      id: 'naha-makishi', place: 'naha', type: 'food', match: ['牧志公設市場'],
      label: '店家與價格', sum: '一樓買海鮮・二樓代煮每人 ¥550（3 道內）',
      sections: [
        { tab: '怎麼點', kind: 'text', p: [
          '「持ち上げ」代煮：① 一樓鮮魚或肉舖挑食材、付食材錢 → ② 拿到二樓食堂 → ③ 食堂煮好上桌，代煮費在食堂付。',
          '代煮費：二樓 10 家食堂，每人 ¥550，最多煮 3 道（Serai 2026-11-20 報導）。下單前先問清楚總價和要等多久。'
        ] },
        { tab: '吃什麼', kind: 'menu', items: [
          { n: '紅肉鮪魚中腹', ja: 'キハダ中落ち', p: '¥600', note: '一樓 与那嶺鮮魚（Serai 2026-11）' },
          { n: '代煮 3 道內', ja: '持ち上げ', p: '¥550／人', note: '二樓食堂收' },
          { n: '滷五花肉', ja: 'ラフテー', p: '¥1,100', note: '二樓 食堂「豊年」單點', img: 'rafute' },
          { n: '苦瓜炒', ja: 'ゴーヤーチャンプルー', p: '¥990', note: '二樓 食堂「豊年」單點', img: 'goya' },
          { n: '沖繩善哉（冰紅豆）', ja: '沖縄ぜんざい', p: '¥500', note: '琉球牛乳餅' },
          { n: '牛奶麻糬', ja: '牛乳餅', p: '¥600', note: '琉球牛乳餅' },
          { n: '義式冰淇淋 3 球', p: '¥850', note: 'H&B ジェラ沖縄（MAPPLE 2025-03）' },
          { n: '伊勢龍蝦、夜光貝、鸚哥魚（イラブチャー）', note: '時價；co-trip 2023 年寫鸚哥魚約 ¥4,000，在「ツバメ」代煮' }
        ], tips: ['Serai 範例：一樓買 3 樣海鮮約 ¥5,000，加代煮費和兩道單點。', '一樓 75 家店、二樓 12 家餐飲（政府廣報 2025-11）。'] },
        { tab: '店家', kind: 'floors', floors: [
          { f: '1F', g: [
            ['鮮魚', '与那嶺鮮魚、長嶺鮮魚店、魚久鮮魚'],
            ['肉舖', '照光精肉店（阿古豬）、丸昌ミート'],
            ['乾貨醃漬', '平田漬物店、かねこ蒲鉾店（魚板）、山城こんぶ店（昆布）'],
            ['甜點', '琉球牛乳餅、城間田芋店（田芋）、H&B ジェラ沖縄（冰淇淋）']
          ] },
          { f: '2F', g: [
            ['食堂（代煮）', '食堂「豊年」、お食事処ツバメ，其他食堂名稱這次沒查到']
          ] }
        ], tips: ['只列報導有寫到的店，不是全部；樓層照報導和店的種類整理。'] },
        { tab: '資訊', kind: 'facts', rows: [
          ['營業', '8:00–22:00（各店不同）'],
          ['最後點餐', '一樓代煮食材 19:45，二樓食堂 20:00'],
          ['公休', '每月第 4 個週日；12 月每天營業'],
          ['交通', '單軌牧志站步行約 5 分']
        ] }
      ],
      src: [
        { t: 'Serai 牧志公設市場（2026-11-20）', u: 'https://serai.jp/?p=1291237' },
        { t: 'MAPPLE 牧志公設市場（2025-03-21 更新）', u: 'https://www.mapple.net/article/50808/' },
        { t: 'co-trip 持ち上げ體驗（2023-06-14）', u: 'https://co-trip.jp/article/613167/' },
        { t: '政府廣報 Highlighting Japan（2025-11）', u: 'https://www.gov-online.go.jp/hlj/ja/november_2025/november_2025-07.html' },
        { t: '第一牧志公設市場 官方 持ち上げ說明', u: 'https://www.makishi-public-market.jp/about/howto/' },
        { t: '站內三港攻略', u: 'guide.html' }
      ]
    },
    {
      id: 'naha-ayumi', place: 'naha', type: 'food', match: ['歩のサーターアンダギー', '歩之沖繩甜甜圈'],
      label: '怎麼買', sum: '只有原味・6 顆 ¥750・只收現金',
      sections: [
        { tab: '怎麼買', kind: 'menu', items: [
          { n: '原味沖繩甜甜圈 6 顆裝', ja: 'サーターアンダギー', p: '¥750', note: '只收現金，一顆約 ¥125', img: 'andagi' }
        ], tips: ['只有原味，沒有黑糖、紅芋口味。', '常常提早賣完，早點去。', '已經不接電話預約。', '2026 年 6 月起，附近的小禄青果店 9:00 起也有賣。'] },
        { tab: '資訊', kind: 'facts', rows: [
          ['位置', '第一牧志公設市場 2F 一角'],
          ['營業', '11:00 起，賣完為止'],
          ['公休', '週日、週三，盂蘭盆、新年、舊曆新年']
        ] }
      ],
      src: [{ t: 'rikei-miler 歩のサーターアンダギー（2026-12-09 更新）', u: 'https://rikei-miler.com/travel/ayumi-sata-andagi/' }]
    },
    {
      id: 'naha-kokusai', place: 'naha', type: 'spot', match: ['國際通（国際通り）'],
      label: '街區介紹', sum: '全長 1.6km・沿路店家營業時間一覽',
      sections: [
        { tab: '介紹', kind: 'text', p: [
          '全長約 1.6 公里，人稱「奇蹟的一英里」，伴手禮、藥妝、餐廳一路排開。県庁前、美栄橋、牧志三個單軌站都能進出。'
        ] },
        { tab: '沿路店家', kind: 'facts', rows: [
          ['御菓子御殿', '松尾店 9:00–22:00，看得到紅芋塔生產線，2F 有咖啡廳'],
          ['唐吉訶德', '國際通店 9:00–翌 5:00；くもじ店 8:00–翌 1:00'],
          ['扭蛋專賣店', 'ハイサイ大樓 2F，9:30–22:00（行程原有資料）'],
          ['LITOR 漢堡', '11:00–23:00'],
          ['花商、南都製菓、大國、札幌藥妝', '營業時間查不到官方資料']
        ] }
      ],
      src: [
        { t: '站內三港攻略', u: 'guide.html' },
        { t: 'GLTJP 御菓子御殿 國際通松尾店', u: 'https://www.gltjp.com/ja/directory/item/17254/' },
        { t: 'NAVITIME 沖縄のドン・キホーテ', u: 'https://www.navitime.co.jp/category/0206006002/47/' }
      ]
    },
    {
      id: 'naha-okashigoten', place: 'naha', type: 'shop', match: ['御菓子御殿'],
      label: '買什麼', sum: '9:00–22:00・元祖紅芋塔・看得到生產線',
      sections: [
        { tab: '買什麼', kind: 'menu', items: [
          { n: '元祖紅芋塔', ja: '元祖紅いもタルト', note: '招牌，有單顆賣' },
          { n: '紅芋蛋糕捲', ja: '紅いもロール' },
          { n: '紅芋起司塔', ja: '紅いもチーズタルト' },
          { n: '金楚糕、黑糖點心、沖繩甜甜圈', img: 'chinsuko' }
        ], tips: ['官方店家頁沒有列價格。'] },
        { tab: '資訊', kind: 'facts', rows: [
          ['營業', '9:00–22:00，全年營業'],
          ['地址', '那霸市松尾 1-2-5，県庁前站步行約 5 分'],
          ['2F', '咖啡廳「ゆくら。」，免費 Wi-Fi'],
          ['付款', '可刷卡；退稅官網沒寫，請問店員']
        ] }
      ],
      src: [{ t: 'GLTJP 御菓子御殿 國際通松尾店', u: 'https://www.gltjp.com/ja/directory/item/17254/' }]
    },
    {
      id: 'naha-litor', place: 'naha', type: 'food', match: ['LITOR'],
      label: '推薦點餐', sum: '水果創意漢堡・招牌鳳梨漢堡・11:00–23:00',
      sections: [
        { tab: '點什麼', kind: 'menu', items: [
          { n: '招牌鳳梨漢堡', ja: 'Signature Pineapple Burger', note: '鳳梨莎莎醬' },
          { n: '酪梨漢堡', ja: 'Avocado Burger' },
          { n: '檸檬羅勒漢堡', ja: 'Lemon Basil Burger', note: '蜂蜜醃檸檬' }
        ], tips: ['查不到單品價格；byFood 寫午餐平均約 US$10。', '和法國主廚合作，Tabelog 漢堡百名店；有兒童餐盤、嬰兒車可進。'] },
        { tab: '資訊', kind: 'facts', rows: [
          ['營業', '11:00–23:00'],
          ['地址', '那霸市久茂地 3-25-20 NORTE 1F'],
          ['交通', '県庁前站步行約 4 分']
        ] }
      ],
      src: [{ t: 'byFood LITOR', u: 'https://www.byfood.com/restaurant/litor-24251' }]
    },
    {
      id: 'naha-donki', place: 'naha', type: 'shop', match: ['國際通店（ドン', '国際通り店（ドン', 'ドン・キホーテ 国際通り'],
      label: '店家資訊', sum: '9:00–翌 5:00・400m 外還有くもじ店',
      sections: [
        { tab: '資訊', kind: 'facts', rows: [
          ['國際通店', '松尾 2-8-19，9:00–翌 5:00，面積大、品項最齊'],
          ['くもじ店', '久茂地 3-29-66，8:00–翌 1:00，5 層樓，主打觀光客，4 個免稅櫃台、有會中文的店員'],
          ['退稅', TAXFREE_NOTE]
        ] }
      ],
      src: [
        { t: 'NAVITIME 沖縄のドン・キホーテ', u: 'https://www.navitime.co.jp/category/0206006002/47/' },
        { t: '琉球新報 くもじ店開幕（2025-06-25）', u: 'https://ryukyushimpo.jp/economics/entry-4374143.html' },
        TAXFREE_SRC
      ]
    },

    /* ================= 石垣島 ================= */
    {
      id: 'ishigaki-andagi', place: 'ishigaki', type: 'food', match: ['ゲンキクール'],
      label: '推薦點餐', sum: '公設市場現炸甜甜圈・配石垣乳酸飲料',
      sections: [
        { tab: '點什麼', kind: 'menu', items: [
          { n: '現炸沖繩甜甜圈', ja: 'サーターアンダギー', note: '公設市場內用區現做現賣', img: 'andagi' },
          { n: 'ゲンキクール', note: '八重山ゲンキ乳業的乳酸飲料，石垣在地口味' }
        ], tips: ['站內攻略寫乳酸飲料 ¥200，這次沒查到官方價格。'] }
      ],
      src: [
        { t: 'GLTJP 石垣市公設市場', u: 'https://www.gltjp.com/ja/directory/item/13820/' },
        { t: '琉球新報 ゲンキ乳業「クール」', u: 'https://ryukyushimpo.jp/news/entry-1390687.html' }
      ]
    },
    {
      id: 'ishigaki-market', place: 'ishigaki', type: 'mall', match: ['ユーグレナモール'],
      label: '樓層導覽', sum: '1F 生鮮與 ¥500 便當・2F 特產・3F いちば食堂',
      sections: [
        { tab: '樓層', kind: 'floors', floors: [
          { f: '1F', g: [['生鮮', '肉、鮮魚、魚板，還有內用區（現炸甜甜圈在這裡）'], ['便當', '島のおにぎり屋うちょうりゃ：大份便當 ¥500（Retty 2024-12 食記）']] },
          { f: '2F', g: [['伴手禮', '石垣市特產品販售中心、T 恤店'], ['體驗', '三線琴體驗']] },
          { f: '3F', g: [['吃飯', 'いちば食堂：定食、沖繩麵、八重山麵、塔可飯、拿坡里麵、午餐肉煎蛋；Tabelog 預算每人 ¥1,000–1,999，各品項價格查不到']] }
        ], tips: ['公設市場共 23 家店。'] },
        { tab: '買什麼', kind: 'text', p: [
          '泡盛（請福、白百合）、米薩織小物（ミンサー織）、黑糖、金楚糕、海鹽、苦瓜乾貨（站內攻略）。',
          'ユーグレナモール是公設市場周邊的商店街，T 恤、島上食材做的甜點、飾品都買得到。'
        ] },
        { tab: '資訊', kind: 'facts', rows: [
          ['公設市場', '9:00–20:00（各店不同），每月第 2、4 個週日公休；12/19 是週六'],
          ['地址', '市場：石垣市大川 208；商店街：大川 203'],
          ['交通', '離島碼頭步行約 9 分；商店街沒有停車場']
        ] }
      ],
      src: [
        { t: 'GLTJP 石垣市公設市場', u: 'https://www.gltjp.com/ja/directory/item/13820/' },
        { t: 'Tabelog いちば食堂', u: 'https://ssl.tabelog.com/en/okinawa/A4705/A470501/47024008/' },
        { t: 'Retty 石垣市公設市場（2026-09-23 更新）', u: 'https://retty.me/restaurant/100001716260/' },
        { t: 'るるぶ ユーグレナモール', u: 'https://rurubu.jp/andmore/spot/80042761' },
        { t: '站內三港攻略', u: 'guide.html' }
      ]
    },
    {
      id: 'ishigaki-otsuka', place: 'ishigaki', type: 'food', match: ['おおつか', '大塚燒肉'],
      label: '推薦點餐', sum: '午餐定食 ¥780・石垣牛五花單點 ¥1,400',
      sections: [
        { tab: '點什麼', kind: 'menu', items: [
          { n: '午餐定食（三選一）', p: '¥780', note: '11:00–14:00；石垣牛燒肉／石垣牛內臟（味噌）／雞肉（味噌）' },
          { n: '定食加肉 50g', p: '¥150' },
          { n: '定食加肉 100g', p: '¥300' },
          { n: '生蛋', p: '¥100' },
          { n: '石垣牛五花', ja: '石垣牛カルビ', p: '¥1,400', img: 'yakiniku' },
          { n: '石垣牛里肌', ja: '石垣牛ロース', p: '¥1,400' },
          { n: '炙燒握壽司 2 貫', ja: '炙り寿司', p: '¥1,200', img: 'ishigakisushi' }
        ], tips: ['白飯加大免費。', '菜單是行程原有資料，這次沒有重新查證。'] },
        { tab: '資訊', kind: 'facts', rows: [['地址', '石垣市大川 270-2']] }
      ],
      src: [{ t: '行程原有資料', u: '' }]
    },
    {
      id: 'ishigaki-cave', place: 'ishigaki', type: 'spot', match: ['鍾乳洞'],
      label: '景點介紹', sum: '大人 ¥1,100・9:00–18:30・洞內有水琴窟',
      sections: [
        { tab: '介紹', kind: 'text', p: [
          '大型鐘乳石洞，洞內有無數鐘乳石，還有水琴窟的療癒聲音和燈光展示。',
          '園區內「石垣食堂」11:00–16:00，用石垣在地食材做家常菜。'
        ] },
        { tab: '資訊', kind: 'facts', rows: [
          ['門票', '大人 ¥1,100、小孩 ¥550'],
          ['營業', '9:00–18:30（最後入洞 18:00），全年無休'],
          ['地址', '石垣市石垣 1666'],
          ['公車', '「八重山自然村入口」下車步行約 15 分']
        ] }
      ],
      src: [{ t: 'るるぶ 石垣島鍾乳洞', u: 'https://rurubu.jp/andmore/spot/80042710' }]
    },
    {
      id: 'ishigaki-taxfree', place: 'ishigaki', type: 'spot', match: ['退稅'],
      label: '怎麼辦', sum: '11/1 起改退稅制・帶護照和全部商品',
      sections: [
        { tab: '怎麼辦', kind: 'text', p: [
          '2026/11/1 起日本免稅改成「退稅制」：買東西時先付含稅價，最後離開日本的港口（這趟是石垣港）再辦確認。',
          '① 拿護照到海關的機台或電子終端 → ② 綠燈就完成；紅燈要到檢查區給海關看商品 → ③ 海關確認帶出境後退稅。退款方式和時間請問購買的店家。'
        ] },
        { tab: '注意', kind: 'facts', rows: [
          ['金額', '同一家店同一天，未稅滿 ¥5,000'],
          ['期限', '購買後 90 天內，且要在登船手續截止前辦'],
          ['商品', '要全部隨身帶著；一張收據少一件，整張收據都不能退'],
          ['消耗品', '在日本吃掉、用掉的食品化妝品不能退，要主動跟海關說'],
          ['郵輪', '海港也能辦；從日本出發又回日本的郵輪，是在最後出境的機場辦']
        ] }
      ],
      src: [TAXFREE_SRC]
    }
  ];

  function norm(s) { return String(s || '').replace(/[✅⚠️🔥💚⭐\s]/g, ''); }
  function find(title, place) {
    var t = norm(title);
    if (!t) return null;
    for (var i = 0; i < LIST.length; i++) {
      var e = LIST[i];
      if (place && e.place && place !== e.place) continue;
      for (var j = 0; j < e.match.length; j++) {
        if (t.indexOf(norm(e.match[j])) >= 0) return e;
      }
    }
    return null;
  }
  function byId(id) { for (var i = 0; i < LIST.length; i++) if (LIST[i].id === id) return LIST[i]; return null; }

  /* 菜色與御守的示意照片：Wikimedia Commons 的自由授權照片，不是店家實拍（2026-12-11 查授權） */
  var PHOTO = {
    maguro: { u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e3/Maguro-don.jpg/250px-Maguro-don.jpg', f: 'Maguro-don.jpg', by: 'Kanko*', lic: 'CC BY 2.0', pg: 'https://commons.wikimedia.org/wiki/File:Maguro-don.jpg' },
    kaisen: { u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0b/Kaisendon.jpg/250px-Kaisendon.jpg', f: 'Kaisendon.jpg', by: '海鮮ドン', lic: 'CC BY-SA 4.0', pg: 'https://commons.wikimedia.org/wiki/File:Kaisendon.jpg' },
    miyakosoba: { u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/47/Miyako_soba.jpg/250px-Miyako_soba.jpg', f: 'Miyako soba.jpg', by: 'Tgokinawa', lic: 'CC BY-SA 4.0', pg: 'https://commons.wikimedia.org/wiki/File:Miyako_soba.jpg' },
    soki: { u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9a/Soki_soba_-_Miyako_island_-_Mar_27_2020_01-20PM.jpeg/250px-Soki_soba_-_Miyako_island_-_Mar_27_2020_01-20PM.jpeg', f: 'Soki soba - Miyako island - Mar 27 2020 01-20PM.jpeg', by: 'Nesnad', lic: 'CC BY 4.0', pg: 'https://commons.wikimedia.org/wiki/File:Soki_soba_-_Miyako_island_-_Mar_27_2020_01-20PM.jpeg' },
    goshuin: { u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2a/Taga_Shrine_Goshuin_20210305.jpg/250px-Taga_Shrine_Goshuin_20210305.jpg', f: 'Taga Shrine Goshuin 20210305.jpg', by: '先従隗始', lic: 'CC0', pg: 'https://commons.wikimedia.org/wiki/File:Taga_Shrine_Goshuin_20210305.jpg' },
    goshuincho: { u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7a/Hoshida_Myokengu_Goshuin-cho.jpg/250px-Hoshida_Myokengu_Goshuin-cho.jpg', f: 'Hoshida Myokengu Goshuin-cho.jpg', by: 'Immanuelle', lic: 'CC BY 4.0', pg: 'https://commons.wikimedia.org/wiki/File:Hoshida_Myokengu_Goshuin-cho.jpg' },
    omamori: { u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/27/Variousomamori.jpg/250px-Variousomamori.jpg', f: 'Variousomamori.jpg', by: 'Leongboy1', lic: '公有領域', pg: 'https://commons.wikimedia.org/wiki/File:Variousomamori.jpg' },
    andagi: { u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/78/Sata_andagi.jpg/250px-Sata_andagi.jpg', f: 'Sata andagi.jpg', by: 'Yatobi', lic: '公有領域', pg: 'https://commons.wikimedia.org/wiki/File:Sata_andagi.jpg' },
    goya: { u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cc/Goya_Champuru_at_Yumenoya.jpg/250px-Goya_Champuru_at_Yumenoya.jpg', f: 'Goya Champuru at Yumenoya.jpg', by: 'Jpatokal', lic: 'CC BY-SA 3.0', pg: 'https://commons.wikimedia.org/wiki/File:Goya_Champuru_at_Yumenoya.jpg' },
    rafute: { u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5e/Okinawan_Rafute.jpg/250px-Okinawan_Rafute.jpg', f: 'Okinawan Rafute.jpg', by: 'David Iwaoka', lic: 'CC BY-SA 4.0', pg: 'https://commons.wikimedia.org/wiki/File:Okinawan_Rafute.jpg' },
    katsudon: { u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1d/Katsudon_of_Fujisoba.jpg/250px-Katsudon_of_Fujisoba.jpg', f: 'Katsudon of Fujisoba.jpg', by: 'ノボホショコロトソ', lic: 'CC BY 4.0', pg: 'https://commons.wikimedia.org/wiki/File:Katsudon_of_Fujisoba.jpg' },
    unadon: { u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e3/Unadon_at_an_unagi_restaurant_in_Tsukiji_by_ayustety.jpg/250px-Unadon_at_an_unagi_restaurant_in_Tsukiji_by_ayustety.jpg', f: 'Unadon at an unagi restaurant in Tsukiji by ayustety.jpg', by: 'ayustety', lic: 'CC BY-SA 2.0', pg: 'https://commons.wikimedia.org/wiki/File:Unadon_at_an_unagi_restaurant_in_Tsukiji_by_ayustety.jpg' },
    onigiri: { u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5e/Pork_and_tamago_onigiri_001.jpg/250px-Pork_and_tamago_onigiri_001.jpg', f: 'Pork and tamago onigiri 001.jpg', by: 'Ocdp', lic: 'CC0', pg: 'https://commons.wikimedia.org/wiki/File:Pork_and_tamago_onigiri_001.jpg' },
    chinsuko: { u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/05/Chinsuko.jpg/250px-Chinsuko.jpg', f: 'Chinsuko.jpg', by: 'Kkkdc', lic: 'CC BY-SA 3.0', pg: 'https://commons.wikimedia.org/wiki/File:Chinsuko.jpg' },
    ikura: { u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fd/Ikura_don.jpg/250px-Ikura_don.jpg', f: 'Ikura don.jpg', by: 'Blue Lotus', lic: 'CC BY 2.0', pg: 'https://commons.wikimedia.org/wiki/File:Ikura_don.jpg' },
    horumon: { u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/41/Horumonyaki.jpg/250px-Horumonyaki.jpg', f: 'Horumonyaki.jpg', by: 'Anzai Keisuke', lic: 'CC BY 2.0', pg: 'https://commons.wikimedia.org/wiki/File:Horumonyaki.jpg' },
    ishigakisushi: { u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1a/Ishigaki_beef_sushi_%2820586849502%29.jpg/250px-Ishigaki_beef_sushi_%2820586849502%29.jpg', f: 'Ishigaki beef sushi (20586849502).jpg', by: 'pelican', lic: 'CC BY-SA 2.0', pg: 'https://commons.wikimedia.org/wiki/File:Ishigaki_beef_sushi_%2820586849502%29.jpg' },
    bibimbap: { u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/44/Dolsot-bibimbap.jpg/250px-Dolsot-bibimbap.jpg', f: 'Dolsot-bibimbap.jpg', by: 'Sous Chef', lic: 'CC BY 2.0', pg: 'https://commons.wikimedia.org/wiki/File:Dolsot-bibimbap.jpg' },
    yakiniku: { u: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b7/Yakiniku_002.jpg/250px-Yakiniku_002.jpg', f: 'Yakiniku 002.jpg', by: 'Jonathan Lin', lic: 'CC BY-SA 2.0', pg: 'https://commons.wikimedia.org/wiki/File:Yakiniku_002.jpg' }

  };
  function photo(m) { return m && m.img ? PHOTO[m.img] || null : null; }
  /* 一個分頁裡用到的照片，去重後列出作者與授權 */
  function photoCredits(sec) {
    var seen = {}, out = [];
    (sec.items || []).forEach(function (m) { var ph = photo(m); if (ph && !seen[m.img]) { seen[m.img] = 1; out.push(ph); } });
    return out;
  }

  /* 離線檔用：一張可收合的靜態介紹（不需要 JS，樓層全部列出） */
  var PLACE = { miyako: '宮古島', naha: '那霸', ishigaki: '石垣島' };
  function h(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function secHTML(sec) {
    var o = '';
    if (sec.kind === 'menu') {
      o += '<ul class="xi-menu">' + (sec.items || []).map(function (m) {
        var ph = photo(m);
        return '<li>' + (ph ? '<img class="xi-ph" src="' + h(ph.u) + '" alt="' + h(m.n) + '示意" loading="lazy" decoding="async" width="56" height="56">' : '') + '<span>' + h(m.n) + (m.ja ? '<i>' + h(m.ja) + '</i>' : '') + (m.note ? '<i>' + h(m.note) + '</i>' : '') +
          '</span>' + (m.p ? '<b>' + h(m.p) + '</b>' : '') + '</li>';
      }).join('') + '</ul>';
      var cr = photoCredits(sec);
      if (cr.length) o += '<p class="xi-cr">圖是示意，不是店家實拍。來源 Wikimedia Commons：' + cr.map(function (c) { return h(c.by) + '（' + h(c.lic) + '）'; }).join('、') + '</p>';
    } else if (sec.kind === 'facts') {
      o += '<dl class="xi-facts">' + (sec.rows || []).map(function (r) {
        return '<div><dt>' + h(r[0]) + '</dt><dd>' + h(r[1]) + '</dd></div>';
      }).join('') + '</dl>';
    } else if (sec.kind === 'floors') {
      o += (sec.floors || []).map(function (f) {
        return '<div class="xi-floor"><b>' + h(f.f) + '</b>' + (f.g || []).map(function (g) {
          return '<p><span>' + h(g[0]) + '</span>' + h(g[1]) + '</p>';
        }).join('') + '</div>';
      }).join('');
    } else {
      o += (sec.p || []).map(function (t) { return '<p>' + h(t) + '</p>'; }).join('');
    }
    if (sec.real && sec.real.length) o += '<p class="xi-real">真實照片：' + sec.real.map(function (r) { return '<a href="' + h(r.u) + '">' + h(r.t) + '</a>'; }).join('、') + '</p>';
    if (sec.tips && sec.tips.length) o += '<ul class="xi-tips">' + sec.tips.map(function (t) { return '<li>' + h(t) + '</li>'; }).join('') + '</ul>';
    return o;
  }
  function staticHTML(e, name) {
    if (!e) return '';
    var title = name ? String(name).replace(/✅/g, '').trim() : '';
    return '<details class="xintro"><summary><span class="xi-k">' + h(e.label || '介紹') + '</span>' +
      (title ? '<span class="xi-n">' + h(title) + '</span>' : '') +
      (e.warn ? '<span class="xi-w">要注意</span>' : '') + '<span class="xi-s">' + h(e.sum || '') + '</span></summary>' +
      '<div class="xi-body">' + (e.warn ? '<div class="xi-warn"><b>要注意：</b>' + h(e.warn) + '</div>' : '') +
      (e.sections || []).map(function (s) { return '<h4>' + h(s.tab) + '</h4>' + secHTML(s); }).join('') +
      '<p class="xi-src">來源（' + h(CHECKED) + ' 查，實際以現場為準）：' + (e.src || []).map(function (s) {
        return s.u ? '<a href="' + h(s.u) + '">' + h(s.t) + '</a>' : h(s.t);
      }).join('、') + '</p></div></details>';
  }
  var CHECKED = '2026-12-11';
  var CSS = '.xintro{margin:8px 0 0;border:1px solid #d8e0ea;border-radius:10px;background:#fff;color:#13263d;font-size:13px;line-height:1.55}' +
    '.xintro summary{cursor:pointer;padding:8px 10px;list-style:none;display:flex;flex-wrap:wrap;gap:4px 8px;align-items:baseline}' +
    '.xintro summary::-webkit-details-marker{display:none}.xintro summary::after{content:"展開 ▾";margin-left:auto;font-size:12px;color:#5b6b7c}' +
    '.xintro[open] summary::after{content:"收起 ▴"}.xi-k{font-weight:800}.xi-n{font-weight:700}.xi-s{color:#5b6b7c;flex-basis:100%}' +
    '.xi-w{font-size:11px;font-weight:800;color:#b42318;border:1px solid #b42318;border-radius:6px;padding:0 5px}' +
    '.xi-body{padding:0 10px 10px;border-top:1px solid #e3e8ef}.xi-body h4{margin:10px 0 4px;font-size:13px;color:#0e3a5d}.xi-body p{margin:4px 0}' +
    '.xi-warn{margin-top:8px;border:1px solid #b42318;border-left-width:4px;border-radius:8px;padding:6px 9px;background:#fdf1ea}.xi-warn b{color:#b42318}' +
    '.xi-menu{list-style:none;margin:0;padding:0}.xi-menu li{display:flex;gap:10px;align-items:baseline;padding:5px 0;border-bottom:1px solid #eef1f5}' +
    '.xi-ph{flex:none;width:56px;height:56px;object-fit:cover;border-radius:8px;background:#eef1f5;align-self:center}.xi-cr{font-size:11.5px;color:#5b6b7c;margin:6px 0 0}' +
    '.xi-menu li span{flex:1;font-weight:700}.xi-menu i{display:block;font-style:normal;font-weight:400;font-size:12px;color:#5b6b7c}.xi-menu li b{white-space:nowrap}' +
    '.xi-facts{margin:0}.xi-facts div{display:grid;grid-template-columns:5.2em 1fr;gap:8px;padding:4px 0;border-bottom:1px solid #eef1f5}.xi-facts dt{font-weight:800}.xi-facts dd{margin:0;overflow-wrap:anywhere}' +
    '.xi-floor{margin:6px 0}.xi-floor>b{display:inline-block;background:#0e3a5d;color:#fff;border-radius:6px;padding:0 7px;font-size:12px}.xi-floor p span{display:block;font-size:12px;color:#5b6b7c}' +
    '.xi-real{margin:6px 0 0;font-size:12.5px;overflow-wrap:anywhere}.xi-real a{color:#146b8c}' +
    '.xi-tips{margin:6px 0 0;padding-left:18px;font-size:12.5px;color:#5b6b7c}.xi-src{font-size:12px;color:#5b6b7c;overflow-wrap:anywhere}.xi-src a{color:#146b8c}' +
    '@media print{.xintro .xi-body{display:block}}';

  root.TripIntro = { list: LIST, find: find, byId: byId, checked: CHECKED, staticHTML: staticHTML, css: CSS, photo: photo, photoCredits: photoCredits };
})(typeof window !== 'undefined' ? window : globalThis);
