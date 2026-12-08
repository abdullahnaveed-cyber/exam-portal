import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCSV, normalizeImport } from "../src/import-utils.js";
test("CSV handles BOM, quoted commas, escaped quotes, multiline cells and CRLF", () => {
  const r = parseCSV('\uFEFFRoll,Name\r\n1,"Ali, A"\r\n2,"a""b\nc"');
  assert.deepEqual(r, [
    { Roll: "1", Name: "Ali, A" },
    { Roll: "2", Name: 'a"b\nc' },
  ]);
  assert.throws(() => parseCSV("Roll,Roll\n1,2"));
  assert.throws(() => parseCSV('Roll,Name\n1,"open'));
});
test("import catches duplicates, wrong IDs and unknown trainer without name matching", () => {
  const users = [{ id: "uid1", role: "trainer", active: true }],
    catalog = ["campus", "slot", "batch"].map((kind) => ({
      id: kind,
      kind,
      active: true,
    }));
  const good = {
    Roll: "1",
    Name: "Student",
    TrainerID: "uid1",
    CampusID: "campus",
    SlotID: "slot",
    BatchID: "batch",
  };
  const r = normalizeImport(
    [good, good, { ...good, Roll: "bad/id" }],
    users,
    catalog,
  );
  assert.equal(r[0].errors.length, 0);
  assert.ok(r[1].errors.includes("Duplicate in file"));
  assert.equal(r[2].errors.length, 1);
});
test("import resolves trainer/campus/slot/batch by exact name (case-insensitive) and rejects unknown or ambiguous names", () => {
  const users = [
    { id: "u1", role: "trainer", active: true, name: "Sir Asad", email: "a@x.com" },
    { id: "u2", role: "trainer", active: true, name: "Sir Bilal", email: "b@x.com" },
    { id: "u3", role: "trainer", active: false, name: "Sir Old", email: "o@x.com" },
  ];
  const catalog = [
    { id: "c1", kind: "campus", name: "Gulshan", active: true },
    { id: "s1", kind: "slot", name: "Monday & Wednesday | 11am to 1pm", active: true },
    { id: "b1", kind: "batch", name: "Batch 22", active: true },
    { id: "b2", kind: "batch", name: "batch 22", active: true },
  ];
  const row = { Roll: "1", Name: "S", TrainerID: "u1", CampusID: "GULSHAN", SlotID: "Monday & Wednesday | 11am to 1pm", BatchID: "Batch 22" };
  const r = normalizeImport([row, { ...row, Roll: "2", BatchID: "b1"}], users, catalog);
  assert.equal(r[0].campus, "c1");
  assert.equal(r[0].slot, "s1");
  assert.ok(r[0].errors.some((e) => e.includes("more than one")));
  assert.equal(r[1].batch, "b1");
  assert.equal(r[1].errors.length, 0);
});
test("capstone import: month number, optional trainer, history marks and per-capstone duplicates", () => {
  const users = [{ id: "u1", role: "trainer", active: true, name: "Sir Asad", email: "a@x.com" }];
  const catalog = [
    { id: "capstone-1", kind: "capstone", name: "Capstone 1 (Month 1)", active: true },
    { id: "capstone-2", kind: "capstone", name: "Capstone 2 (Month 2)", active: true },
    { id: "c1", kind: "campus", name: "Gulshan", active: true },
    { id: "s1", kind: "slot", name: "Morning", active: true },
    { id: "b1", kind: "batch", name: "Batch 22", active: true },
  ];
  const base = { Roll: "1", Name: "S", CampusID: "Gulshan", SlotID: "Morning", BatchID: "Batch 22" };
  const r = normalizeImport(
    [
      { ...base, Capstone: "Month 1", Viva: "20", Project: "50", TrainerID: "Nobody" },
      { ...base, Capstone: "2", Result: "Absent" },
      { ...base, Capstone: "1" },
      { ...base, Capstone: "9" },
      { ...base, Roll: "2", Capstone: "1", Viva: "99", Project: "1" },
    ],
    users,
    catalog,
  );
  assert.equal(r[0].capstone, "capstone-1");
  assert.equal(r[0].history.kind, "marks");
  assert.equal(r[0].trainerUid, "");
  assert.equal(r[0].warnings.length, 1);
  assert.equal(r[0].errors.length, 0);
  assert.equal(r[1].history.kind, "absent");
  assert.ok(r[2].errors.includes("Duplicate in file"));
  assert.ok(r[3].errors.some((e) => e.includes("Unknown capstone")));
  assert.ok(r[4].errors.length > 0);
});

test("Trainer Email, blank alias fallback and historical consistency", () => {
  const users=[{id:"u",role:"trainer",active:true,email:"trainer@example.com",name:"Trainer"}];
  const catalog=[...['campus','slot','batch'].map(kind=>({id:kind,kind,active:true})),{id:"capstone-1",kind:"capstone",active:true}];
  const base={Roll:"001",Name:"Student",TrainerUID:"", "Trainer Email":"TRAINER@example.com",Campus:"campus",Slot:"slot",Batch:"batch"};
  const [good,partial,conflict,unknown,pending]=normalizeImport([base,{...base,Roll:"002",Project:40},{...base,Roll:"003",Viva:20,Project:30,Result:"Fail"},{...base,Roll:"004",Viva:20,Project:30,Result:"maybe"},{...base,Roll:"005",Viva:20,Project:30,Result:"Pending"}],users,catalog,undefined,"capstone-1");
  assert.equal(good.trainerUid,"u");assert.equal(good.roll,"001");assert.deepEqual(good.errors,[]);
  for(const r of [partial,conflict,unknown,pending]) assert.ok(r.errors.length);
});
test("assignment-only import ignores marks and rejects ambiguous/inactive trainers", async()=>{
  const {normalizeAssignments}=await import('../src/import-utils.js');
  const users=[{id:'a',role:'trainer',active:true,email:'a@x.test',name:'Same'},{id:'b',role:'trainer',active:true,email:'b@x.test',name:'Same'},{id:'c',role:'trainer',active:false,email:'c@x.test',name:'Old'}];
  const catalog=[{id:'capstone-3',kind:'capstone',active:true}];
  const rows=normalizeAssignments([{Roll:'001',TrainerEmail:'a@x.test',Viva:99},{Roll:'002',Trainer:'Same'},{Roll:'003',TrainerEmail:'c@x.test'},{Roll:'001',TrainerEmail:'b@x.test'}],users,catalog,'capstone-3');
  assert.deepEqual(rows[0].errors,[]);assert.equal(rows[0].trainerUid,'a');assert.equal(rows[0].history,undefined);assert.equal(rows[0].roll,'001');
  for(const r of rows.slice(1))assert.ok(r.errors.length);
});
test("reject duplicate normalized CSV headers",()=>assert.throws(()=>parseCSV('Roll,Trainer Email,trainer_email\n1,a,b')));
test("capstone matching and Present filter",async()=>{const {DEFAULT_CAPSTONES,matchCapstone,resultParams}=await import('../src/capstone.js');assert.equal(matchCapstone(DEFAULT_CAPSTONES,'Month 3').id,'capstone-3');assert.equal(matchCapstone(DEFAULT_CAPSTONES,'invalid 3'),null);assert.deepEqual(resultParams('Evaluated'),{status:'Evaluated'});});
test("private exam codes bind roster hash to test, student and credential",async()=>{const {rosterHash,randomSalt}=await import('../src/test-utils.js');const code=randomSalt();assert.match(code,/^[a-f0-9]{24}$/);const h=await rosterHash('t','001','Name',code);assert.notEqual(h,await rosterHash('t','001','Name'));assert.notEqual(h,await rosterHash('t','002','Name',code));assert.equal(h,await rosterHash('t','001','name',code));});
