// events.js — the words of 《星尘绘图师》: the discovery log's flavour
// lines and the choice events that interrupt a survey. Every name, creature
// and ruin here was invented for this game.
//
// A discovery line is picked by category. A choice event carries options;
// each option lists its resource effects as plain data ({ fuel, hull,
// cores, days }) plus the log line that follows, so state.js can apply any
// option without knowing the story.

export const DISCOVERY_TEXTS = {
  ruins: [
    '断裂的石环上刻着从未见过的星图符号，拓印已存入数据核心。',
    '半埋在尘土里的观测塔仍在转动，镜头对着一片空无一物的天区。',
    '我们在废墟里找到一间标本室：所有展柜都空着，只有标签完好。',
    '古老的航道信标熄灭已久，基座上留着一行小字：「我们到过这里。」',
    '沉降的城市穹顶下，街道的走向恰好指向归航信标的方向。',
    '一具石化的航行者坐在控制台前，手边放着没写完的日志。',
  ],
  signal: [
    '收到一段每隔 47 秒重复一次的脉冲，节奏像在数质数。',
    '某个方向的背景噪声里藏着和弦，录下来像一首没写完的歌。',
    '漂流的求救浮标只重复一句话：「别相信静默区。」已标注方位。',
    '我们的呼叫被原样弹了回来，延迟却比光速应有的慢了三秒。',
  ],
  derelict: [
    '一艘无名货船的残骸在轨道上缓缓翻滚，货舱封条完好。',
    '打捞到一只逃生舱，里面的航行日志只剩最后一页。',
    '废弃的采矿平台还挂着当年的产量表，最后一行写着「够了」。',
    '残骸的船名被刻意磨去了，但船型从未在任何船厂登记过。',
  ],
  creature: [
    '气态层的发光浮游群绕着船体盘旋，像在好奇地打量我们。',
    '冰原下有巨大的影子与我们平行移动了十分钟，然后沉了下去。',
    '登陆点的菌毯会在脚步声里发亮，整片平原随之呼吸。',
    '一种六足生物远远地看着登陆艇，直到我们离开才转身。',
  ],
  vista: [
    '双星在峡谷尽头同时落下，整片盐原被染成浅紫色。',
    '环带的光正好穿过大气，地面上落了一场缓慢的金雨。',
    '站在高原边缘能看见曲率的弧线，和弧线外更深的黑。',
  ],
  find: [
    '测绘无人机传回完整地貌，这片区域的星图补上了最后一块空白。',
    '在环形山底部发现了罕见的同位素结晶，已小心封存。',
    '本地的磁场异常画出了一幅天然的星图，与我们的航线惊人地吻合。',
    '冰层下封着一整片古代海洋的剖面，像一页被冻住的书。',
    '我们在峡谷里找到一串脚印，止于悬崖，又在悬崖对面继续。',
  ],
};

// Choice events. `where` limits which planet types can raise the event.
// Effects are deltas; a negative day count is impossible (days only ever go
// down as time passes), so time costs are written as positive `days` spent.
export const CHOICE_EVENTS = [
  {
    id: 'silent-vault',
    title: '静默的库房',
    where: ['barren', 'shattered', 'desert'],
    body: '废墟深处有一间密封库房，门上的计数器显示它已等待了四千年。强行开启可能触发防卫机制，绕过它则什么都不会发生。',
    options: [
      { label: '小心拆解外门', effects: { cores: 6 }, outcome: '库房里是成套的古代测绘仪，数据核心因此充盈起来。' },
      { label: '远程爆破开启', effects: { cores: 9, hull: -12 }, outcome: '爆破震裂了外壳，碎片划伤船体，但库房里的收获比预想更多。' },
      { label: '记录坐标，离开', effects: {}, outcome: '我们在星图上标注了库房的位置，留给后来的人。' },
    ],
  },
  {
    id: 'choir-signal',
    title: '合唱信号',
    where: ['ocean', 'ice', 'jungle'],
    body: '那段和弦般的信号在我们靠近时变得清晰，像在邀请回应。回应可能暴露位置，不回应则可能错过一次相遇。',
    options: [
      { label: '以同样的和弦回应', effects: { cores: 5 }, outcome: '对方回赠了一整段星域水文数据，像一份见面礼。' },
      { label: '只监听，不回应', effects: { cores: 2 }, outcome: '我们录下了完整的信号结构，虽未相遇，亦有所获。' },
      { label: '全速离开这片水域', effects: { fuel: -4 }, outcome: '引擎全开，我们把那段和弦甩在了身后。' },
    ],
  },
  {
    id: 'drifting-capsule',
    title: '漂流的逃生舱',
    where: ['gas', 'ocean', 'barren'],
    body: '逃生舱的信标还在闪烁。把它拖回船上需要消耗燃料调整轨道，舱里也许有人，也许只有一段故事。',
    options: [
      { label: '调整轨道，打捞它', effects: { fuel: -5, cores: 4 }, outcome: '舱里没有人，只有一位航行者留给后来者的星图笔记。' },
      { label: '扫描后继续航行', effects: { cores: 1 }, outcome: '扫描确认舱内没有生命迹象，我们为它点亮了一盏引航灯。' },
    ],
  },
  {
    id: 'crystal-choir',
    title: '歌唱的晶体林',
    where: ['ice', 'desert', 'jungle'],
    body: '晶体林在风里发出持续的低鸣，登陆队的仪器显示其内部有规整的能量纹路。取样需要时间，而天色不会等人。',
    options: [
      { label: '驻留取样（耗 2 天）', effects: { days: 2, cores: 7 }, outcome: '两天后，我们带着会随温度变调的晶体样本离开。' },
      { label: '只录下声音就走', effects: { cores: 2 }, outcome: '那段低鸣被收进日志，成了全船最受欢迎的起床铃。' },
    ],
  },
  {
    id: 'ash-storm',
    title: '灰烬风暴',
    where: ['lava', 'desert', 'shattered'],
    body: '轨道预报显示一场带电的灰烬风暴正扑向登陆点。抢在它前面完成勘测，或是升空避开，代价各不相同。',
    options: [
      { label: '抢时间完成勘测', effects: { hull: -8, cores: 6 }, outcome: '我们在风暴边缘收回了登陆艇，船体蒙尘，数据完整。' },
      { label: '升空避开风暴', effects: { days: 1 }, outcome: '风暴肆虐了一整天，我们在轨道上看着它把大地重新描了一遍。' },
    ],
  },
  {
    id: 'the-gardener',
    title: '园丁',
    where: ['jungle', 'ocean'],
    body: '丛林空地中央立着一台仍在工作的园艺机，照料着一片不属于这颗星球的花圃。它的主人不在，花却开得很好。',
    options: [
      { label: '留下补给，交换种子', effects: { cores: 5, fuel: 3 }, outcome: '园艺机回赠了一包种子和一小罐它收集的凝露燃料。' },
      { label: '只拍照，不打扰', effects: { cores: 1 }, outcome: '我们把花圃的照片钉在餐厅的墙上，注明了坐标。' },
    ],
  },
  {
    id: 'mirror-sea',
    title: '镜海',
    where: ['ocean', 'ice'],
    body: '海面平得反常，连我们的倒影都比本体更清晰。水下有缓慢移动的光带，正在拼写某种重复的图案。',
    options: [
      { label: '下潜，靠近光带', effects: { days: 1, cores: 8 }, outcome: '光带是一群趋光的深海生物，它们绕着登陆艇排成了一幅星图。' },
      { label: '在岸边记录图案', effects: { cores: 3 }, outcome: '图案重复了七次才停下，我们把它原样收进了日志。' },
    ],
  },
];

export function discoveryLine(rng, category) {
  const pool = DISCOVERY_TEXTS[category] ?? DISCOVERY_TEXTS.find;
  return rng.pick(pool);
}
