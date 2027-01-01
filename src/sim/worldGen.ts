import {
  ActiveEvent,
  NpcState,
  RegionId,
  RegionState,
  WorldResource,
  WorldState,
} from "./types";
import { nextRand, pick, randInt, uid } from "./rng";

export const OPENING_EVENTS: ActiveEvent[] = [
  {
    id: "open-0",
    templateId: "opening_0",
    eyebrow: "序章 · 雨夜入仙门",
    title: "碎玉破庙 · 石阶微光",
    sceneArt: "ruined-shrine",
    regionId: "broken_temple",
    npcIds: [],
    isOpening: true,
    isMajor: true,
    body:
      "暮雨初歇，山岚顺着断壁灌进青雨破庙。你原本只是避雨的凡俗游子，却在湿滑的石阶缝隙里，看见半枚裂开的青白灵玉正幽幽呼吸。\n\n檐角铜铃无风自响。直觉告诉你：这东西既能引你叩开仙门，也可能是一场灭顶之灾的信标。",
    choices: [
      {
        id: "take_jade",
        label: "拾起灵玉，贴身参悟",
        sublabel: "先一步踏入微弱灵气感应",
      },
      {
        id: "leave_bait",
        label: "以湿泥掩半，留作诱饵",
        sublabel: "退入梁柱阴影，静待谁来寻它",
      },
      {
        id: "bury_jade",
        label: "挖开青苔，深埋避劫",
        sublabel: "只记下纹路，不急于沾染因果",
      },
      {
        id: "search_shrine",
        label: "先搜查破庙供桌与神龛",
        sublabel: "庙中油灯尚温，或许不止灵玉一物",
      },
    ],
  },
];

export function buildOpeningNode(
  step: number,
  state: WorldState
): ActiveEvent {
  const jadeTaken = state.player.karmaTags.includes("碎玉在身");
  const jadeBuried = state.player.karmaTags.includes("掩玉避锋");
  const lampChecked = state.player.karmaTags.includes("庙龛遗札");

  if (step === 1) {
    return {
      id: `open-1-${state.day}`,
      templateId: "opening_1",
      eyebrow: "序章 · 门外孤灯",
      title: "雨中踏石而来的散修",
      sceneArt: "ruined-shrine",
      regionId: "broken_temple",
      npcIds: ["shen_qinghe"],
      isOpening: true,
      isMajor: true,
      body: jadeTaken
        ? "灵玉贴着掌心发烫不过片刻，山道上便浮起一盏昏黄油灯。来人青衫微湿，自称「竹烟散修」沈清河，笑容温润如春水：\n\n「小友夜宿荒庙，莫非避雨？方才我似觉这里有一缕故人遗玉的气息……」"
        : jadeBuried
        ? "青苔刚覆好，门外便传来极轻的踏水声。来人撑伞提灯，衣襟干爽得出奇，自称沈清河，目光却在石阶与你袖口间停了半息。\n\n「此处灵气散而未绝，小友可曾见过一枚裂纹青玉？」"
        : lampChecked
        ? "你在神龛暗格摸出一张残破符纸，字迹潦草：「勿信提灯青衫人」。话音未落，门外果然亮起一盏孤灯。自称沈清河的温润修士拱手微笑：\n\n「深夜打扰，敢问小友是否捡到一物？」"
        : "石阶上灵玉半露。一盏油灯循山道而来，青衫修士沈清河止步阶前，神态温和，眼角却藏着一丝难掩的急迫：\n\n「这庙久无人烟，小友倒好胆色。不知可曾留意阶下异状？」",
      choices: [
        {
          id: "greet_honest",
          label: "拱手示好，坦诚相待",
          sublabel: "若对方真是善缘，或许能引路入门",
        },
        {
          id: "stay_guarded",
          label: "不动声色，借话锋试探",
          sublabel: "压低呼吸，留意其袖中与灵息破绽",
        },
        {
          id: "offer_clue",
          label: "以残玉/线索交换入道情报",
          sublabel: "不求白拿，只换一门引气口诀与坊市路引",
        },
        {
          id: "slip_out",
          label: "借风灭灯，翻窗遁入后山",
          sublabel: "宁可错过机缘，也不与不明修士独处",
        },
      ],
    };
  }

  if (step === 2) {
    return {
      id: `open-2-${state.day}`,
      templateId: "opening_2",
      eyebrow: "序章 · 第二道气息",
      title: "林雾骤裂，杀机临门",
      sceneArt: "ruined-shrine",
      regionId: "broken_temple",
      npcIds: ["shen_qinghe", "lin_wuyou"],
      isOpening: true,
      isMajor: true,
      body:
        "风雨忽然一滞。庙后松林窜出第二道黑影——是个左肩渗血的灰衣女修（林无忧），脚步踉跄却反手扣住一枚铁蒺藜。沈清河脸色微变，袖底悄然滑出一缕极淡的灰白腥气！\n\n「交出残玉，我替你压住追兵。」女修喘息低喝，声音冷冽；沈清河却轻笑后退半步：「两位，不如坐下来分个清楚。」",
      choices: [
        {
          id: "help_wounded",
          label: "递出止血散/引路护住伤者林无忧",
          sublabel: "与负伤者共退，可能结下善缘亦可能沾上仇家",
        },
        {
          id: "pit_two",
          label: "将灵玉异象抛向二人之间",
          sublabel: "借势制造混乱，坐收渔利或趁机脱身",
        },
        {
          id: "side_shen",
          label: "暂且站到看似稳重的沈清河一侧",
          sublabel: "赌他实力与体面，先保眼下性命",
        },
        {
          id: "play_mortal",
          label: "熄灯缩角，装作受惊凡人",
          sublabel: "抹去自身存在感，暗中记下二人手段",
        },
      ],
    };
  }

  return {
    id: `open-3-${state.day}`,
    templateId: "opening_3",
    eyebrow: "序章 · 破晓启程",
    title: "天色微青，五方路开",
    sceneArt: "ruined-shrine",
    regionId: "broken_temple",
    npcIds: [],
    isOpening: true,
    isMajor: true,
    body:
      "子夜风雨终于散尽，破庙外云海翻涌，露出远山青绿的轮廓。经过今夜一遭，你已隐约感到天地间游离的微弱灵气正随呼吸进出经脉。\n\n五方山河各有气数，而今夜留在庙中的人物与因果，早已各自散入雾里。",
    choices: [
      {
        id: "go_market",
        label: "赴竹烟坊市，听风声换丹药",
        sublabel: "人多眼杂，消息灵通，风险适中",
      },
      {
        id: "go_valley",
        label: "循药香入云栖药谷",
        sublabel: "灵草丰茂，但常有散修争抢",
      },
      {
        id: "go_river",
        label: "去寒江渡口，避开追踪",
        sublabel: "鱼龙混杂，易遇流亡修士与奇遇",
      },
      {
        id: "stay_temple",
        label: "暂留青雨破庙吐纳稳固",
        sublabel: "灵气虽薄，却能先理清今夜所得",
      },
    ],
  };
}

function buildRegions(): Record<RegionId, RegionState> {
  return {
    broken_temple: {
      id: "broken_temple",
      name: "青雨破庙",
      subtitle: "山门外缘 · 幽静旧址",
      description: "残瓦苍苔，灵气稀薄，却时常有避雨散修与遗落旧物在此交汇。",
      qiDensity: 24,
      danger: 16,
      rumorHeat: 18,
      weather: "细雨",
      coords: { x: 22, y: 74 },
      adjacent: ["bamboo_market", "cold_river", "mist_valley"],
      resources: [
        {
          id: "res-init-moss",
          name: "露华石苔",
          kind: "herb",
          rarity: "common",
          regionId: "broken_temple",
          value: 14,
          spawnDay: 1,
          maturingDays: 0,
          contenders: [],
          description: "生于湿阶阴处的微灵苔藓，勉强可助凡人感应气机。",
        },
      ],
    },
    bamboo_market: {
      id: "bamboo_market",
      name: "竹烟坊市",
      subtitle: "散修聚集 · 暗流交易",
      description: "青竹雾掩的半山集市，消息、残卷与真假难辨的丹药每日流转。",
      qiDensity: 38,
      danger: 28,
      rumorHeat: 64,
      weather: "晴岚",
      coords: { x: 52, y: 58 },
      adjacent: ["broken_temple", "mist_valley", "red_cliff", "cold_river"],
      resources: [
        {
          id: "res-init-slip",
          name: "残缺引气札",
          kind: "manual",
          rarity: "rare",
          regionId: "bamboo_market",
          value: 35,
          spawnDay: 1,
          maturingDays: 1,
          contenders: [],
          description: "不知哪位落魄修士抵押在茶摊角落的半卷手札。",
        },
      ],
    },
    mist_valley: {
      id: "mist_valley",
      name: "云栖药谷",
      subtitle: "灵草丰饶 · 争端频发",
      description: "终年云雾锁谷，草木生机极旺，每逢灵潮便引来各方抢摘。",
      qiDensity: 66,
      danger: 48,
      rumorHeat: 45,
      weather: "浓雾",
      coords: { x: 30, y: 26 },
      adjacent: ["broken_temple", "bamboo_market", "red_cliff"],
      resources: [
        {
          id: "res-init-zhi",
          name: "百年青芝",
          kind: "herb",
          rarity: "rare",
          regionId: "mist_valley",
          value: 52,
          spawnDay: 1,
          maturingDays: 2,
          contenders: [],
          description: "芝盖如翡翠，药气已渐溢谷口，数双眼睛正盯着它。",
        },
      ],
    },
    red_cliff: {
      id: "red_cliff",
      name: "赤崖残窟",
      subtitle: "古修遗府 · 劫数汹涌",
      description: "丹崖陡峭，遍布塌陷洞府与残破禁制，大机缘与横死只隔一线。",
      qiDensity: 82,
      danger: 72,
      rumorHeat: 58,
      weather: "血煞",
      coords: { x: 76, y: 24 },
      adjacent: ["bamboo_market", "mist_valley", "cold_river"],
      resources: [
        {
          id: "res-init-cave",
          name: "玄铁石窟封印",
          kind: "cave",
          rarity: "mythic",
          regionId: "red_cliff",
          value: 110,
          spawnDay: 1,
          maturingDays: 4,
          contenders: [],
          description: "崖壁禁制出现一丝龟裂，隐隐透出古旧丹香与冷意。",
        },
      ],
    },
    cold_river: {
      id: "cold_river",
      name: "寒江渡口",
      subtitle: "流亡驿道 · 善恶莫测",
      description: "青江寒雾弥漫，过往舟船不问来历，最易藏人，也最易遭背刺。",
      qiDensity: 44,
      danger: 42,
      rumorHeat: 50,
      weather: "细雨",
      coords: { x: 78, y: 74 },
      adjacent: ["broken_temple", "bamboo_market", "red_cliff"],
      resources: [
        {
          id: "res-init-dew",
          name: "寒江玉露",
          kind: "relic",
          rarity: "rare",
          regionId: "cold_river",
          value: 46,
          spawnDay: 1,
          maturingDays: 1,
          contenders: [],
          description: "黎明雾退前凝于渡口石碑的微寒灵露。",
        },
      ],
    },
  };
}

function makeNpc(
  id: string,
  name: string,
  sect: string,
  realmIdx: number,
  locationId: RegionId,
  spiritStones: number,
  trueProfile: NpcState["trueProfile"],
  observedMask: Omit<NpcState["observedMask"], "witnessedNotes" | "confirmedHostile" | "confirmedTrustworthy">,
  bag: string[] = []
): NpcState {
  const maxHp = 60 + realmIdx * 24;
  const power = 20 + realmIdx * 18 + (trueProfile.alignment === "evil" ? 10 : 0);
  return {
    id,
    name,
    sect,
    realmIdx,
    cultivation: realmIdx * 10,
    hp: maxHp,
    maxHp,
    power,
    spiritStones,
    locationId,
    goal: "seek_herb",
    alive: true,
    bag,
    grudges: {},
    allies: [],
    trueProfile,
    observedMask: {
      ...observedMask,
      witnessedNotes: [],
      confirmedHostile: false,
      confirmedTrustworthy: false,
    },
    lastActionText: `停驻于当地，静观风雨`,
  };
}

function buildNpcs(): Record<string, NpcState> {
  const list: NpcState[] = [
    // 伪装极深的邪修：表层温和如玉
    makeNpc(
      "shen_qinghe",
      "沈清河",
      "散修（自称竹烟茶客）",
      4,
      "broken_temple",
      85,
      {
        alignment: "evil",
        disguise: "gentle_scholar",
        ambition: 88,
        greed: 82,
        loyalty: 12,
        deception: 92,
      },
      {
        title: "青衫提灯客",
        apparentAura: "温润",
        rumoredTags: ["懂些药理", "出手阔绰"],
        suspicion: 10,
      },
      ["腐息散"]
    ),
    // 真正的硬骨善修：表层冷峻寡言，内心重诺
    makeNpc(
      "lin_wuyou",
      "林无忧",
      "断剑游修",
      3,
      "broken_temple",
      22,
      {
        alignment: "righteous",
        disguise: "cold_loner",
        ambition: 55,
        greed: 18,
        loyalty: 90,
        deception: 20,
        vendettaTargetId: "shen_qinghe",
      },
      {
        title: "负伤剑客",
        apparentAura: "清冷",
        rumoredTags: ["寡言", "似有旧伤"],
        suspicion: 0,
      },
      ["旧铁令"]
    ),
    // 真正善良的采药女修，但有救师兄的执念，必要时也会抢草
    makeNpc(
      "su_wan",
      "苏晚",
      "百草庵外门",
      2,
      "mist_valley",
      28,
      {
        alignment: "righteous",
        disguise: "none",
        ambition: 45,
        greed: 24,
        loyalty: 82,
        deception: 15,
      },
      {
        title: "背篓药女",
        apparentAura: "温润",
        rumoredTags: ["常救伤者", "急寻灵芝"],
        suspicion: 0,
      },
      ["清心丹"]
    ),
    // 笑面老者：表面古朴和蔼，实则精于算计的利己派
    makeNpc(
      "mo_laodao",
      "莫老道",
      "青云观弃徒",
      5,
      "bamboo_market",
      110,
      {
        alignment: "opportunist",
        disguise: "kind_elder",
        ambition: 70,
        greed: 86,
        loyalty: 25,
        deception: 84,
      },
      {
        title: "茶摊卦师",
        apparentAura: "古朴",
        rumoredTags: ["消息灵通", "爱卖残图"],
        suspicion: 18,
      },
      ["真假洞府图"]
    ),
    // 宗门傲慢弟子：自私但讲体面
    makeNpc(
      "zhao_chen",
      "赵尘",
      "苍岳宗内门",
      5,
      "mist_valley",
      140,
      {
        alignment: "selfish",
        disguise: "none",
        ambition: 84,
        greed: 65,
        loyalty: 48,
        deception: 35,
      },
      {
        title: "玉冠少侠",
        apparentAura: "凌厉",
        rumoredTags: ["剑势颇盛", "瞧不起散修"],
        suspicion: 0,
      },
      ["苍岳护符"]
    ),
    // 直接作恶的魔修：不屑伪装
    makeNpc(
      "gu_yansha",
      "顾炎煞",
      "赤骸谷余孽",
      6,
      "red_cliff",
      130,
      {
        alignment: "evil",
        disguise: "none",
        ambition: 94,
        greed: 90,
        loyalty: 10,
        deception: 28,
      },
      {
        title: "红袍疤面修",
        apparentAura: "凌厉",
        rumoredTags: ["血债累累", "常守赤崖"],
        suspicion: 70,
      },
      ["血魂珠"]
    ),
    // 看似怯懦的草药小姑娘：其实是扒手与毒师
    makeNpc(
      "bai_lu",
      "白露",
      "无名小修",
      2,
      "bamboo_market",
      45,
      {
        alignment: "opportunist",
        disguise: "shy_herb_girl",
        ambition: 60,
        greed: 82,
        loyalty: 18,
        deception: 88,
      },
      {
        title: "低头采果女",
        apparentAura: "怯懦",
        rumoredTags: ["胆小爱哭", "常混坊市"],
        suspicion: 8,
      },
      ["迷烟粉"]
    ),
    // 寒江摆渡人：中立高人，偏重等价交换
    makeNpc(
      "jiang_wuwang",
      "江无妄",
      "寒江摆渡",
      7,
      "cold_river",
      200,
      {
        alignment: "selfish",
        disguise: "none",
        ambition: 40,
        greed: 52,
        loyalty: 62,
        deception: 30,
      },
      {
        title: "蓑衣舟子",
        apparentAura: "古朴",
        rumoredTags: ["渡人不问仇", "修为难测"],
        suspicion: 0,
      },
      ["渡江木牌"]
    ),
    // 落魄炼丹师：心善却穷困潦倒
    makeNpc(
      "lu_qingshan",
      "陆青山",
      "云游丹师",
      3,
      "cold_river",
      18,
      {
        alignment: "righteous",
        disguise: "none",
        ambition: 52,
        greed: 30,
        loyalty: 78,
        deception: 12,
      },
      {
        title: "背炉破衫客",
        apparentAura: "潦倒",
        rumoredTags: ["手艺不错", "缺灵石"],
        suspicion: 0,
      },
      ["补气丹"]
    ),
    // 铁血猎修：只认利益与悬赏
    makeNpc(
      "han_tie",
      "韩铁",
      "悬赏客",
      4,
      "cold_river",
      72,
      {
        alignment: "opportunist",
        disguise: "none",
        ambition: 68,
        greed: 78,
        loyalty: 40,
        deception: 42,
      },
      {
        title: "断刀黑衣人",
        apparentAura: "凌厉",
        rumoredTags: ["收钱办事", "盯过通缉犯"],
        suspicion: 22,
      },
      ["追魂针"]
    ),
    // 隐忍的散修兄长：常往来赤崖寻弟
    makeNpc(
      "zhou_mu",
      "周牧",
      "散修",
      4,
      "red_cliff",
      40,
      {
        alignment: "righteous",
        disguise: "none",
        ambition: 50,
        greed: 28,
        loyalty: 86,
        deception: 18,
      },
      {
        title: "风霜行者",
        apparentAura: "潦倒",
        rumoredTags: ["寻亲多年", "熟赤崖暗道"],
        suspicion: 0,
      },
      ["避煞符"]
    ),
    // 骄纵却没那么坏的世家子
    makeNpc(
      "ye_xinglan",
      "叶星澜",
      "叶氏仙族旁支",
      3,
      "bamboo_market",
      155,
      {
        alignment: "selfish",
        disguise: "none",
        ambition: 72,
        greed: 55,
        loyalty: 56,
        deception: 25,
      },
      {
        title: "折扇贵公子",
        apparentAura: "清冷",
        rumoredTags: ["灵石甚多", "爱凑奇闻"],
        suspicion: 0,
      },
      ["润脉玉佩"]
    ),
  ];

  const record: Record<string, NpcState> = {};
  for (const n of list) record[n.id] = n;
  return record;
}

export function createInitialWorld(seedInput?: number): WorldState {
  const seed =
    typeof seedInput === "number" && Number.isFinite(seedInput)
      ? Math.abs(Math.floor(seedInput)) % 999999
      : Math.floor(Math.random() * 900000) + 100000;

  const state: WorldState = {
    version: 1,
    seed,
    rngState: seed >>> 0,
    day: 1,
    luckTide: 0,
    nextTideShiftDay: 8,
    regions: buildRegions(),
    npcs: buildNpcs(),
    player: {
      name: "无名旅人",
      realmIdx: 0,
      cultivation: 0,
      hp: 80,
      maxHp: 80,
      qi: 10,
      maxQi: 30,
      spiritStones: 8,
      locationId: "broken_temple",
      luck: {
        destiny: 46,
        fortune: 48,
        tribulation: 36,
        veil: 52,
      },
      karmaTags: [],
      inventory: [
        {
          id: "item-poultice",
          name: "凡俗止血散",
          kind: "pill",
          rarity: "common",
          qty: 1,
          effectHint: "外敷可恢复约 28 点气血",
          usable: true,
        },
        {
          id: "item-starter-moss",
          name: "露华石苔",
          kind: "herb",
          rarity: "common",
          qty: 1,
          effectHint: "青雨庙阶采得的灵苔，可入丹炉炼制凝气丹或疗伤散",
          usable: false,
        },
      ],
      relations: {},
      skyAttention: 6,
      alive: true,
      rebirthUsed: false,
      openingStep: 0,
      ending: null,
      battlesWon: 0,
      choicesMade: 0,
      alchemySkill: 10,
      allies: [],
      bountyClaims: 0,
    },
    pendingQueue: [],
    chronicle: [
      {
        id: "init-1",
        day: 1,
        scope: "self",
        tone: "normal",
        title: "初入青雨破庙",
        text: "第 1 日夜，你在雨势渐歇时踏入山间破庙，世界种子已定，十二位散修与宗门人各自游走。",
        regionId: "broken_temple",
      },
    ],
    activeEvent: OPENING_EVENTS[0],
    activeDuel: null,
    activeBounty: null,
    lastAlchemy: null,
    lastResolution: null,
    offlineSummary: null,
  };

  // Seed subtle initial randomness so each run feels distinct from day 1
  state.luckTide = randInt(state, -10, 12);
  state.player.luck.destiny += randInt(state, -6, 10);
  state.player.luck.fortune += randInt(state, -6, 10);
  state.player.luck.tribulation += randInt(state, -6, 8);
  state.player.luck.veil += randInt(state, -6, 8);

  // Give NPCs slightly randomized opening goals
  for (const npc of Object.values(state.npcs)) {
    npc.goal = pick(state, ["seek_herb", "cultivate", "trade", "explore_cave"]);
    if (npc.id === "lin_wuyou") {
      npc.hp = Math.round(npc.maxHp * 0.58);
      npc.grudges["shen_qinghe"] = 75;
    }
    if (npc.id === "shen_qinghe") {
      npc.grudges["lin_wuyou"] = 45;
    }
    state.player.relations[npc.id] = {
      trust: 0,
      fear: 0,
      debt: 0,
      met: false,
      lastSeenDay: 0,
      lastSeenRegion: npc.locationId,
    };
  }

  // Slight random extra resource on map
  if (nextRand(state) > 0.35) {
    const extraRegion: RegionId = pick(state, ["mist_valley", "cold_river", "red_cliff"]);
    const res: WorldResource = {
      id: uid(state, "res"),
      name: pick(state, ["夜光凝草", "风纹碎碑", "古丹残灰"]),
      kind: pick(state, ["herb", "relic", "pill"]),
      rarity: "rare",
      regionId: extraRegion,
      value: 40,
      spawnDay: 1,
      maturingDays: randInt(state, 0, 2),
      contenders: [],
      description: "随今日气运潮汐提前显露的微弱灵机。",
    };
    state.regions[extraRegion].resources.push(res);
  }

  return state;
}
