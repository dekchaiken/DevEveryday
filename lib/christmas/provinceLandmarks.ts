// แลนด์มาร์กประจำจังหวัด: แต่ละห้องมีสิ่งก่อสร้างหรือสัญลักษณ์ที่คนในจังหวัดจำได้ทันที
// วาดเป็นโมเดลสามมิติเรียบง่ายแบบเดียวกับฉาก (ไม่ใช้รูปถ่าย) อยู่ไกลเลยแนวเขาด้านหลังต้นไม้
// ช่องที่ 1 อยู่ใกล้ต้นไม้ (เห็นได้แม้จอมือถือแนวตั้ง) ช่องที่ 2 อยู่อีกฝั่ง เห็นเมื่อหมุนกล้อง

export type Signature =
  | "clocktower" // หอนาฬิกาทอง (เชียงราย ตรัง นนทบุรี)
  | "citygate" // ประตูเมืองเก่า (ท่าแพ เชียงใหม่ / ประตูชุมพล โคราช)
  | "lannaviharn" // วิหารล้านนาหลังคาซ้อนกับเจดีย์ทอง (ลำปางหลวง)
  | "burmese" // วัดไทใหญ่หลังคาซ้อนหลายชั้นริมหนอง (แม่ฮ่องสอน)
  | "phumin" // วิหารจัตุรมุขวัดภูมินทร์ (น่าน)
  | "teakhouse" // คุ้มไม้สักขนมปังขิง (แพร่)
  | "dam" // เขื่อนคอนกรีตโค้ง ไฟประตูระบายน้ำ
  | "buddha" // พระพุทธรูปองค์ใหญ่สีทอง
  | "whitebuddha" // พระพุทธรูปองค์ใหญ่สีขาว
  | "phutok" // ภูทอก ภูเขาหินทรายมีสะพานไม้รอบ (บึงกาฬ)
  | "khmer" // ปราสาทหินขอม (พนมรุ้ง พิมาย ศีขรภูมิ)
  | "stadium" // สนามฟุตบอลเปิดไฟ (บุรีรัมย์)
  | "stonepillars" // มอหินขาว (ชัยภูมิ)
  | "dinosaur" // ไดโนเสาร์คอยาว (กาฬสินธุ์ ขอนแก่น)
  | "mesa" // ภูกระดึง ภูเขายอดตัด (เลย)
  | "nadun" // พระธาตุนาดูน (มหาสารคาม)
  | "obstower" // หอชมเมืองสูง (สุพรรณบุรี ร้อยเอ็ด มุกดาหาร)
  | "bridge" // สะพานข้ามแม่น้ำ ไฟส่องตลอดแนว
  | "thatphanom" // พระธาตุพนม ทรงบัวเหลี่ยมสีขาวยอดทอง
  | "naga" // พญานาคโผล่จากแม่น้ำโขง และบั้งไฟพญานาค
  | "bigchedi" // พระมหาเจดีย์ทรงระฆังสีขาวยอดทอง (นครศรีฯ ร้อยเอ็ด)
  | "goldchedi" // เจดีย์ทองล้านนา (หริภุญชัย)
  | "orangechedi" // พระปฐมเจดีย์ องค์ระฆังสีส้มทอง
  | "candle" // เทียนพรรษาแกะสลัก (อุบล)
  | "lotus" // ทะเลบัวแดง (อุดร ปทุมธานี)
  | "rockets" // บั้งไฟ (ยโสธร)
  | "toad" // พิพิธภัณฑ์คางคกยักษ์ (ยโสธร)
  | "threeprang" // พระปรางค์สามยอด (ลพบุรี)
  | "dragon" // มังกรจีนบนเสา (นครสวรรค์ สุพรรณบุรี)
  | "fivebuddha" // พระพุทธรูปขาวห้าองค์ วัดพระธาตุผาซ่อนแก้ว (เพชรบูรณ์)
  | "crocodile" // ชาละวัน (พิจิตร)
  | "viharn" // พระอุโบสถไทยหลังคาซ้อนช่อฟ้า (พิษณุโลก ฉะเชิงเทรา)
  | "erawan" // ช้างสามเศียร (สมุทรปราการ)
  | "saltfarm" // นาเกลือและกังหันลม (สมุทรสาคร)
  | "floatingmarket" // เรือพายในตลาดน้ำแขวนตะเกียง (อัมพวา ดำเนินสะดวก)
  | "mondop" // มณฑปพระพุทธบาท (สระบุรี)
  | "recline" // พระนอนองค์ใหญ่ (สิงห์บุรี)
  | "hillstairs" // บันไดขึ้นเขาประดับไฟ วัดบนยอดเขา
  | "ganesha" // พระพิฆเนศองค์ใหญ่ปางนอน (ฉะเชิงเทรา)
  | "cathedral" // อาสนวิหารยอดแหลมคู่ (จันทบุรี)
  | "mansion" // ตึกเจ้าพระยาอภัยภูเบศร (ปราจีนบุรี)
  | "sanctuary" // ปราสาทสัจธรรม (ชลบุรี)
  | "kwaibridge" // สะพานข้ามแม่น้ำแคว (กาญจนบุรี)
  | "hillpalace" // พระนครคีรี เขาวัง (เพชรบุรี)
  | "jars" // โอ่งมังกร (ราชบุรี)
  | "mosque" // มัสยิดกลางโดมเขียว (ปัตตานี นราธิวาส สตูล ยะลา)
  | "holemountain" // เขาอกทะลุ (พัทลุง)
  | "mermaid" // นางเงือกทอง แหลมสมิหลา (สงขลา)
  | "mailbox" // ตู้ไปรษณีย์ใหญ่ที่สุด เบตง (ยะลา)
  | "srivijaya" // พระบรมธาตุไชยา ศิลปะศรีวิชัย (สุราษฎร์ธานี)
  | "waterchedi" // เจดีย์กลางน้ำ (พะเยา ระยอง)
  | "nailrock" // เขาตะปู (พังงา)
  | "tigercave" // วัดถ้ำเสือ บันไดขึ้นยอดเขาหินปูน (กระบี่)
  | "elephants" // ช้างสุรินทร์
  | "cavebuddha" // พระพุทธรูปในถ้ำบนเขา (หนองบัวลำภู)
  | "warship" // เรือหลวงชุมพร (ชุมพร)
  | "stiltvillage" // บ้านไม้ชาวประมงบนเสาเหนือน้ำ (ตราด ระนอง)
  | "waterfall"; // น้ำตกไหลจากหน้าผา (นครนายก)

export type ProvinceLook = { sig: Signature[]; blurb?: string };

export const PROVINCE: Record<string, ProvinceLook> = {
  // ภาคเหนือ
  "chiang-mai": { sig: ["citygate"] },
  "chiang-rai": { sig: ["clocktower"] },
  lampang: { sig: ["lannaviharn"], blurb: "วัดพระธาตุลำปางหลวงต้องแสงไฟ ทะเลหมอกบนดอยลำปาง" },
  lamphun: { sig: ["goldchedi"], blurb: "พระธาตุหริภุญชัยสีทองอร่าม เมืองเก่าแห่งล้านนา" },
  "mae-hong-son": { sig: ["burmese"], blurb: "วัดจองคำจองกลางริมหนองจองคำ เมืองสามหมอก" },
  nan: { sig: ["phumin"], blurb: "วิหารจัตุรมุขวัดภูมินทร์ ใต้ดาวหนาวเมืองน่าน" },
  phayao: { sig: ["waterchedi"], blurb: "กว๊านพะเยายามค่ำ เจดีย์วัดติโลกอารามกลางน้ำ" },
  phrae: { sig: ["teakhouse"], blurb: "คุ้มไม้สักลายฉลุ เมืองแพร่แห่ระเบิด" },
  uttaradit: { sig: ["dam"], blurb: "เขื่อนสิริกิติ์เปิดไฟ ขุนเขาเมืองลับแล" },
  // ภาคอีสาน
  "amnat-charoen": { sig: ["buddha"], blurb: "พระมงคลมิ่งเมืององค์ใหญ่บนภูสูง เมืองแห่งธรรมะ" },
  "bueng-kan": { sig: ["phutok"], blurb: "ภูทอกกลางทุ่ง สะพานไม้วนรอบหน้าผา ริมโขงบึงกาฬ" },
  buriram: { sig: ["khmer", "stadium"], blurb: "ปราสาทหินพนมรุ้งต้องไฟ และสนามฟุตบอลเปิดไฟสว่างไกล" },
  chaiyaphum: { sig: ["stonepillars"], blurb: "มอหินขาวกลางทุ่งหญ้า ใต้ท้องฟ้าเต็มดาว" },
  kalasin: { sig: ["dinosaur"], blurb: "ไดโนเสาร์แห่งภูกุ้มข้าว ทุ่งนากว้างกับเขื่อนลำปาว" },
  "khon-kaen": { sig: ["dinosaur"] },
  loei: { sig: ["mesa"] },
  "maha-sarakham": { sig: ["nadun"], blurb: "พระธาตุนาดูน สะดือแห่งอีสาน ท่ามกลางทุ่งนา" },
  mukdahan: { sig: ["obstower", "bridge"], blurb: "หอแก้วมุกดาหารริมโขง สะพานมิตรภาพทอดข้ามน้ำ" },
  "nakhon-phanom": { sig: ["thatphanom", "naga"], blurb: "พระธาตุพนมสีขาวยอดทอง พญานาคเฝ้าแม่น้ำโขง" },
  "nakhon-ratchasima": { sig: ["citygate", "khmer"] },
  "nong-bua-lamphu": { sig: ["cavebuddha"], blurb: "พระพุทธรูปขาวในถ้ำเอราวัณบนภูเขา" },
  "nong-khai": { sig: ["bridge", "naga"], blurb: "สะพานมิตรภาพไทย-ลาวยามค่ำ และบั้งไฟพญานาคเหนือโขง" },
  "roi-et": { sig: ["obstower", "bigchedi"], blurb: "หอโหวด 101 กับพระมหาเจดีย์ชัยมงคล บึงพลาญชัยยามค่ำ" },
  "sakon-nakhon": { sig: ["thatphanom"], blurb: "พระธาตุเชิงชุมริมหนองหาร ทะเลสาบใหญ่แห่งอีสาน" },
  sisaket: { sig: ["khmer"], blurb: "ปราสาทสระกำแพงใหญ่ ทุ่งนาและแสงดาวเมืองศรีสะเกษ" },
  surin: { sig: ["elephants", "khmer"], blurb: "ช้างสุรินทร์ ปราสาทศีขรภูมิต้องแสงไฟ" },
  "ubon-ratchathani": { sig: ["candle"], blurb: "เทียนพรรษาแกะสลักองค์ใหญ่ ริมแม่น้ำมูล" },
  "udon-thani": { sig: ["lotus"], blurb: "ทะเลบัวแดงหนองหานกุมภวาปี ยามค่ำแสงดาว" },
  yasothon: { sig: ["rockets", "toad"], blurb: "บั้งไฟพุ่งขึ้นฟ้า คางคกยักษ์พญาคันคาก" },
  // ภาคกลาง
  bangkok: { sig: [] },
  ayutthaya: { sig: [] },
  "ang-thong": { sig: ["buddha"], blurb: "พระพุทธมหานวมินทร์องค์ใหญ่ วัดม่วง ใต้แสงดาว" },
  "chai-nat": { sig: ["dam"], blurb: "เขื่อนเจ้าพระยาเปิดไฟ สายน้ำและทุ่งนาเมืองชัยนาท" },
  "kamphaeng-phet": { sig: ["whitebuddha"], blurb: "อุทยานประวัติศาสตร์ พระพุทธรูปโบราณกลางเมืองเก่า" },
  lopburi: { sig: ["threeprang"], blurb: "พระปรางค์สามยอดต้องแสงไฟ เมืองลิงลพบุรี" },
  "nakhon-nayok": { sig: ["dam", "waterfall"], blurb: "เขื่อนขุนด่านปราการชลและน้ำตกในหุบเขา" },
  "nakhon-pathom": { sig: ["orangechedi"], blurb: "องค์พระปฐมเจดีย์สีส้มทองต้องไฟ สูงเด่นกลางเมือง" },
  "nakhon-sawan": { sig: ["dragon"], blurb: "มังกรทองแห่งปากน้ำโพ ต้นแม่น้ำเจ้าพระยา" },
  nonthaburi: { sig: ["clocktower", "bridge"], blurb: "หอนาฬิกาท่าน้ำนนท์ สะพานข้ามเจ้าพระยาเปิดไฟ" },
  "pathum-thani": { sig: ["lotus"], blurb: "เมืองดอกบัว ไฟเมืองและคลองรังสิตยามค่ำ" },
  phetchabun: { sig: ["fivebuddha"] },
  phichit: { sig: ["crocodile"], blurb: "ชาละวันแห่งบึงสีไฟ ทุ่งนาเมืองพิจิตร" },
  phitsanulok: { sig: ["viharn"], blurb: "วิหารพระพุทธชินราชริมแม่น้ำน่าน เรือนแพยามค่ำ" },
  "samut-prakan": { sig: ["erawan"], blurb: "ช้างเอราวัณสามเศียรสีทองแดง ไฟเมืองปากน้ำ" },
  "samut-sakhon": { sig: ["saltfarm"], blurb: "นาเกลือและกังหันลมริมทะเล เมืองประมงมหาชัย" },
  "samut-songkhram": { sig: ["floatingmarket"], blurb: "ตลาดน้ำอัมพวายามค่ำ เรือแขวนตะเกียงและหิ่งห้อย" },
  saraburi: { sig: ["mondop"], blurb: "มณฑปพระพุทธบาทยอดทอง ขุนเขาเมืองสระบุรี" },
  "sing-buri": { sig: ["recline"], blurb: "พระนอนองค์ใหญ่สีทอง ทุ่งนาริมแม่น้ำเจ้าพระยา" },
  sukhothai: { sig: ["whitebuddha"] },
  "suphan-buri": { sig: ["obstower", "dragon"], blurb: "หอคอยบรรหาร-แจ่มใส และอาคารมังกรสวรรค์" },
  "uthai-thani": { sig: ["hillstairs"], blurb: "บันไดขึ้นเขาสะแกกรัง เรือนแพริมแม่น้ำ" },
  // ภาคตะวันออก
  chonburi: { sig: ["sanctuary"] },
  chachoengsao: { sig: ["ganesha", "viharn"], blurb: "พระพิฆเนศองค์ใหญ่ และพระอุโบสถวัดโสธรสีขาว" },
  chanthaburi: { sig: ["cathedral"], blurb: "อาสนวิหารยอดแหลมริมน้ำจันท์ เมืองอัญมณี" },
  prachinburi: { sig: ["mansion"], blurb: "ตึกเจ้าพระยาอภัยภูเบศรสไตล์ยุโรป ใต้แสงไฟ" },
  rayong: { sig: ["waterchedi"], blurb: "พระเจดีย์กลางน้ำปากแม่น้ำระยอง เกาะเสม็ดไกล ๆ" },
  "sa-kaeo": { sig: ["khmer"], blurb: "ปราสาทสด๊กก๊อกธมต้องแสงไฟ ชายแดนตะวันออก" },
  trat: { sig: ["stiltvillage"], blurb: "หมู่บ้านชาวประมงบนเสา เกาะช้างไกลกลางทะเล" },
  // ภาคตะวันตก
  kanchanaburi: { sig: ["kwaibridge"] },
  phetchaburi: { sig: ["hillpalace"], blurb: "พระนครคีรีบนเขาวัง ต้นตาลและไฟเมืองเพชร" },
  "prachuap-khiri-khan": { sig: ["hillstairs"], blurb: "เขาช่องกระจก อ่าวประจวบ และเกาะกลางทะเล" },
  ratchaburi: { sig: ["jars", "floatingmarket"], blurb: "โอ่งมังกรราชบุรี และตลาดน้ำดำเนินสะดวก" },
  tak: { sig: ["dam"], blurb: "เขื่อนภูมิพลเปิดไฟ ขุนเขาแนวชายแดนตะวันตก" },
  // ภาคใต้
  chumphon: { sig: ["warship"], blurb: "เรือหลวงชุมพรเปิดไฟ ทะเลอ่าวไทยและเกาะกลางน้ำ" },
  krabi: { sig: ["tigercave"] },
  "nakhon-si-thammarat": { sig: ["bigchedi"], blurb: "พระบรมธาตุเจดีย์สีขาวยอดทอง ใจกลางเมืองคอน" },
  narathiwat: { sig: ["mosque"], blurb: "มัสยิดกลางยามค่ำ ทะเลและป่าพรุปลายด้ามขวาน" },
  pattani: { sig: ["mosque"], blurb: "มัสยิดกลางโดมเขียวสะท้อนสระน้ำ เมืองปัตตานี" },
  phuket: { sig: ["whitebuddha"] },
  "phang-nga": { sig: ["nailrock"], blurb: "เขาตะปูกลางอ่าวพังงา ภูเขาหินปูนใต้แสงดาว" },
  phatthalung: { sig: ["holemountain"], blurb: "เขาอกทะลุและทะเลน้อย นกน้ำและดอกบัวยามค่ำ" },
  ranong: { sig: ["stiltvillage"], blurb: "บ่อน้ำร้อน หมู่บ้านบนเสา และเกาะกลางอันดามัน" },
  satun: { sig: ["mosque"], blurb: "มัสยิดมำบังกลางเมือง ภูเขาหินปูนกลางทะเลสตูล" },
  songkhla: { sig: ["mermaid"] },
  "surat-thani": { sig: ["srivijaya"], blurb: "พระบรมธาตุไชยาศิลปะศรีวิชัย และหมู่เกาะอ่าวไทย" },
  trang: { sig: ["clocktower"], blurb: "หอนาฬิกาเมืองตรัง ภูเขาหินปูนกลางทะเลอันดามัน" },
  yala: { sig: ["mailbox", "mosque"], blurb: "ตู้ไปรษณีย์ใหญ่ที่สุดเบตง ขุนเขาในหมอกปลายด้ามขวาน" },
};

export function provinceLook(id: string): ProvinceLook {
  return PROVINCE[id] ?? { sig: [] };
}

// ---------- ธีมรอบลานทั้งวง: ของประกอบฉากและแลนด์มาร์กรองตามภูมิภาค ----------
export type PropKind =
  | "lannahouse" | "thaihouse" | "isanhut" | "shophouse" | "minichedi" | "whitechedi" | "miniprang" | "sala"
  | "coconut" | "sugarpalm" | "pine" | "fruittree" | "buffalo" | "elephant" | "longtail" | "fishboat"
  | "umbrella" | "lanternpole" | "shrine" | "minimosque" | "xmastree" | "windmill" | "karstmini" | "stilthouse" | "nagapost";

export type Flavor = "lanna" | "isan" | "mekong" | "central" | "metro" | "ancient" | "eastsea" | "west" | "gulf" | "andaman" | "deepsouth";

const MEKONG = new Set(["nong-khai", "bueng-kan", "nakhon-phanom", "mukdahan", "loei", "ubon-ratchathani"]);
const ANDAMAN = new Set(["phuket", "krabi", "phang-nga", "trang", "satun", "ranong"]);
const DEEPSOUTH = new Set(["pattani", "yala", "narathiwat"]);

export function provinceFlavor(id: string, region: string, kind: string): Flavor {
  if (MEKONG.has(id)) return "mekong";
  if (ANDAMAN.has(id)) return "andaman";
  if (DEEPSOUTH.has(id)) return "deepsouth";
  if (region === "ภาคเหนือ") return "lanna";
  if (region === "ภาคอีสาน") return "isan";
  if (region === "ภาคใต้") return "gulf";
  if (region === "ภาคตะวันตก") return kind === "sea" ? "gulf" : "west";
  if (region === "ภาคตะวันออก") return kind === "sea" ? "eastsea" : "central";
  if (kind === "city") return "metro";
  if (kind === "ancient") return "ancient";
  if (kind === "sea") return "gulf";
  return "central";
}

type Plan = [PropKind, number][];
const FLAVOR_PROPS: Record<Flavor, Plan> = {
  lanna: [["pine", 34], ["lannahouse", 12], ["minichedi", 6], ["lanternpole", 8], ["sala", 4], ["xmastree", 8]],
  isan: [["sugarpalm", 34], ["isanhut", 18], ["buffalo", 12], ["whitechedi", 6], ["sala", 5], ["xmastree", 10]],
  mekong: [["sugarpalm", 26], ["isanhut", 14], ["nagapost", 8], ["whitechedi", 5], ["buffalo", 6], ["longtail", 6], ["xmastree", 8]],
  central: [["sugarpalm", 28], ["thaihouse", 16], ["buffalo", 8], ["minichedi", 6], ["sala", 6], ["longtail", 6], ["fruittree", 10], ["xmastree", 10]],
  metro: [["shophouse", 14], ["shrine", 3], ["sala", 3], ["longtail", 8], ["fruittree", 10], ["xmastree", 12]],
  ancient: [["miniprang", 10], ["thaihouse", 8], ["sugarpalm", 12], ["sala", 4], ["longtail", 8], ["xmastree", 8]],
  eastsea: [["coconut", 22], ["fruittree", 16], ["shophouse", 5], ["fishboat", 12], ["shrine", 2], ["stilthouse", 5], ["xmastree", 8]],
  west: [["fruittree", 20], ["thaihouse", 10], ["sugarpalm", 10], ["sala", 4], ["elephant", 3], ["xmastree", 8]],
  gulf: [["coconut", 26], ["fishboat", 12], ["shophouse", 6], ["shrine", 2], ["stilthouse", 6], ["sala", 3], ["xmastree", 8]],
  andaman: [["coconut", 26], ["longtail", 14], ["karstmini", 10], ["shophouse", 6], ["stilthouse", 4], ["xmastree", 8]],
  deepsouth: [["coconut", 22], ["minimosque", 6], ["fishboat", 10], ["stilthouse", 6], ["fruittree", 10], ["xmastree", 6]],
};
// ของเฉพาะจังหวัดเพิ่มจากธีมภูมิภาค
const EXTRA_PROPS: Record<string, Plan> = {
  "chiang-mai": [["umbrella", 10], ["lanternpole", 6]],
  "chiang-rai": [["pine", 10]],
  "mae-hong-son": [["pine", 12]],
  surin: [["elephant", 8]],
  "samut-sakhon": [["windmill", 12]],
  "samut-songkhram": [["longtail", 8], ["windmill", 4]],
  chanthaburi: [["fruittree", 14]],
  rayong: [["fruittree", 10]],
  phetchaburi: [["sugarpalm", 18]],
  "nakhon-sawan": [["shrine", 4]],
  "suphan-buri": [["shrine", 3]],
  bangkok: [["shrine", 2], ["longtail", 4]],
  chonburi: [["shrine", 2], ["shophouse", 4]],
  songkhla: [["shrine", 3]],
  phuket: [["shophouse", 6], ["shrine", 2]],
  satun: [["minimosque", 4]],
  yala: [["fruittree", 14]],
  kanchanaburi: [["stilthouse", 6]],
  "uthai-thani": [["stilthouse", 6]],
  ayutthaya: [["miniprang", 6]],
  sukhothai: [["miniprang", 6]],
  phitsanulok: [["stilthouse", 5]],
};
// แลนด์มาร์กรองที่วางรอบลาน (ด้านข้างและด้านหลัง) ตามภูมิภาค
const FLAVOR_SECONDARY: Record<Flavor, Signature[]> = {
  lanna: ["lannaviharn", "goldchedi", "teakhouse", "waterchedi", "hillstairs"],
  isan: ["viharn", "nadun", "rockets", "lotus", "bigchedi", "waterchedi"],
  mekong: ["naga", "bridge", "nadun", "viharn", "stiltvillage"],
  central: ["viharn", "floatingmarket", "buddha", "waterchedi", "bigchedi", "hillstairs"],
  metro: ["viharn", "bridge", "floatingmarket", "obstower", "bigchedi"],
  ancient: ["viharn", "whitebuddha", "floatingmarket", "bigchedi"],
  eastsea: ["stiltvillage", "whitebuddha", "viharn", "hillstairs", "waterchedi"],
  west: ["waterfall", "stiltvillage", "viharn", "hillstairs", "buddha"],
  gulf: ["stiltvillage", "whitebuddha", "viharn", "hillstairs", "bigchedi"],
  andaman: ["stiltvillage", "whitebuddha", "hillstairs", "viharn", "waterchedi"],
  deepsouth: ["mosque", "stiltvillage", "hillstairs", "viharn"],
};

export type ProvinceScene = {
  flavor: Flavor;
  // ช่องรอบลาน 0–4 พร้อมขนาด (ช่อง 0/1 แลนด์มาร์กหลักของจังหวัด ช่อง 2–4 แลนด์มาร์กรอง)
  landmarks: { sig: Signature; slot: number; scale: number }[];
  props: { kind: PropKind; n: number }[];
};

export function provinceScene(id: string, region: string, kind: string): ProvinceScene {
  const flavor = provinceFlavor(id, region, kind);
  const sig = provinceLook(id).sig;
  const landmarks: ProvinceScene["landmarks"] = sig.slice(0, 2).map((s, i) => ({ sig: s, slot: i, scale: 1 }));
  const used = new Set<Signature>(sig);
  // สลับลำดับตามรหัสจังหวัด จังหวัดใกล้กันจึงได้แลนด์มาร์กรองต่างกัน
  let h = 7;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  const pool = FLAVOR_SECONDARY[flavor].filter((s) => !used.has(s));
  for (let i = pool.length - 1; i > 0; i--) {
    h = (h * 16807) % 2147483647;
    const j = h % (i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  // ช่องที่เหลือ: ถ้าจังหวัดมีแลนด์มาร์กเดียว ใช้ช่อง 1 ด้วย กรุงเทพฯ/อยุธยามีฉากเดิมที่ช่อง 0/1 อยู่แล้ว
  const free = sig.length === 0 ? [2, 3, 4] : sig.length === 1 ? [1, 2, 3, 4] : [2, 3, 4];
  free.forEach((slot, i) => {
    const s = pool[i % pool.length];
    if (s) landmarks.push({ sig: s, slot, scale: slot === 1 ? 0.9 : 0.8 });
  });
  const merged = new Map<PropKind, number>();
  for (const [k, n] of [...FLAVOR_PROPS[flavor], ...(EXTRA_PROPS[id] ?? [])]) merged.set(k, (merged.get(k) ?? 0) + n);
  return { flavor, landmarks, props: [...merged].map(([k, n]) => ({ kind: k, n })) };
}
