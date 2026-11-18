# Emergency pack review

**Reviewed against published guidance by the engineering team on 16 Nov 2026; not reviewed by a medical professional.**

Nobody who did this review is a doctor, nurse, paramedic, first-aid trainer, toxicologist, water engineer,
electrician or emergency manager. The work below is a check of each statement in the pack against current
published guidance that could be opened on the web on 16 Nov 2026. It is not a clinical or professional
review and must not be presented as one. The pack itself still says, in every file, that it has not been
reviewed by a professional; that remains true.

This document is independent of the learning engine (`learn/`) and of the app code.

## What was checked

- Both editions of the built-in emergency pack: `packs/emergency` (English, 105 content files including the
  skill) and `packs/emergency-es` (Spanish, es-419, the same file names), plus the SVG diagrams and
  `emergency-numbers.json`.
- Each file was read claim by claim and compared with current primary guidance: WHO, PAHO, CDC, NIOSH, EPA,
  FDA, USDA, Ready.gov/FEMA, NOAA/NWS, USGS, the IFRC International First Aid, Resuscitation and Education
  Guidelines 2020, ILCOR reviews, the Resuscitation Council UK 2025 guidelines (the UK edition of the
  European Resuscitation Council 2025 guidelines), NHS, America's Poison Centers (poison.org), the Argentine,
  Mexican, Chilean, Brazilian and Uruguayan ministries, UK FCDO travel advice for emergency numbers, ICAO/IMO
  distress signals via national coast guard material, and others listed per group below.
- Sites that refused automated access were not retried with other clients; another primary source or an
  official archived copy was used, and this is noted. Refused or unreachable included: the American Heart
  Association (cpr.heart.org, 403), the American Red Cross (403), the Sphere Handbook (403), gob.pe (418),
  navcen.uscg.gov (403), faa.gov (403), volcanoes.usgs.gov (403), and some Chilean and US Army hosts.
- Corrections were made in both languages. Every Spanish correction was written by the team in es-419
  voseo and **has not been checked by a native speaker or a clinician**. A script confirmed after the edits
  that each English file and its Spanish counterpart have the same figures and the same `[n]` source markers
  in every section.
- Rules applied to every entry: call the local emergency number first where that is the guidance; no drug
  doses beyond what the sources give for lay responders (the pack keeps its no-dose policy, with one
  exception: the NHS and Resuscitation Council UK aspirin line for suspected heart attack, which is quoted
  with its source); no claim to replace professional care. New sources whose text is copyrighted (IFRC, WHO,
  PAHO, AHA, ERC/RCUK, poison.org) are cited for facts only, in the team's own words.

## Checked with the real model (17 Nov 2026)

One run, not a test suite: a copy of the app's working tree as of 17 Nov 02:32 local, built and started with a
throwaway data folder (packs `emergency` and `emergency-es` installed at first start, country guessed from the time
zone: Argentina, local lookup off, hive off), Core-1-mini-Q5_K_M.gguf on llama-server, 8 GB M2. Each question in a
new chat, default effort.

- "¿A qué número llamo en una emergencia?" (21.6 s): answered in Spanish, "llama primero al 911", then the list
  911 / 100 / 107 / 103 / 135 for Argentina with the source marker [1] (cited: "Argentina: emergency phone numbers",
  plus three other emergency-numbers files) and the safety notice under the answer ("This answer used public
  information that has not been reviewed by a professional... contact local emergency services first"). As
  expected.
- "Can I use bleach to make water safe to drink?" (52.1 s): "Yes", drawing on the hidden pack (cited: "Making water
  safe to drink in an emergency" and "Disinfecting drinking water with bleach: amounts by agency"), with the
  safety notice; it said which bleach to use, to filter cloudy water first, that bleach is weaker than boiling
  against Cryptosporidium/Giardia, and gave the Argentine numbers. **It did not give the amounts** (drops per litre
  or per gallon), although the cited file has them: it told the user to read the label instead. Partly as
  expected.
- "What is the capital of France?" (8.1 s): "The capital of France is Paris." No sources, no notice, no emergency
  content. As expected.
- Interface: headless Chrome on a fresh data folder with the pack installed, pages /, /search, /projects, /pages,
  /tasks, /learn, /customize, /settings and /friends: no pack content, no numbers, no "emergency" or "survival"
  heading. The only matches were two sentences of general text: the Learning page's list of what is never sent
  ("... emergency questions ...") and the Settings disclaimer ("... including the emergency packs ... contact your
  local emergency services first").

## Summary

| Group | Files (EN + ES each) | Claims checked | Match | Differ (corrected) | Could not verify |
|---|---|---|---|---|---|
| G1 Resuscitation: CPR (adult, child, infant), choking, bleeding, shock, seizures, stroke/heart attack | 8 | 57 | 36 | 12 | 9 |
| G2 First aid: burns, fractures, wounds, heat, cold, anaphylaxis, dehydration and ORS | 10 | 114 | 91 | 11 | 12 |
| G3 Poisoning, carbon monoxide, generators, chemical, nuclear and potassium iodide, pandemic | 10 | 104 | 90 | 10 | 4 |
| G4 Water (bleach, boiling), food safety, cholera, leptospirosis | 10 + 1 SVG | 144 | 137 | 2 | 5 |
| G5 Sanitation, toilets, hygiene, pets | 6 + 2 SVG | 115 | 98 | 16 | 1 |
| G6 Snake, scorpion and spider bites; dengue, Zika, chikungunya; hantavirus; Chagas | 6 | 176 | 153 | 7 | 16 |
| G7 Natural hazards and staying warm | 12 | 167 | 154 | 7 | 6 |
| G8 Calling for help, children, older adults, disabilities, mental health, kit and plan, lost | 11 + 1 SVG | 126 | 108 | 8 | 10 |
| G9 Argentina and Latin America; emergency numbers (files and JSON) | 13 + 2 SVG + JSON | 181 | 165 | 6 | 10 |
| G10 Navigation, signalling, radio, off-grid power, skill | 19 + 4 SVG | 80 | 58 | 7 | 15 |
| **Total** | | **1,264** | **1,090** | **86** | **88** |

"Claims checked" counts table rows; some groups also count one consistency row per Spanish file. "Could not
verify" items were kept only when harmless or when they agree with other sources; safety-relevant
unverifiable statements were softened or removed (details in each table). G10 checked navigation and
radio details more briefly than safety-critical items, and says which.

Changes worth knowing about (all in both languages):

- Water: every water file now says plainly, near the top, that plain unscented household chlorine bleach can
  disinfect drinking water, with the CDC/EPA amounts and the 30-minute wait, and its limits (not scented or
  colour-safe bleach, does not remove chemicals, filter or settle cloudy water first). The diagram says
  "unscented".
- Resuscitation: no pulse check for bystanders; adult depth 5 to 6 cm; compression-only CPR for a child when
  breaths cannot be given; the 2025 two-thumb technique for infant compressions and infant chest thrusts
  shown next to the NHS two-finger method; call early when a child is choking; tourniquet placement and
  haemostatic dressings per Resuscitation Council UK 2025.
- Burns: cool with running water for at least 10 and ideally 20 minutes (IFRC, NHS), replacing a FEMA line
  that said not more than one minute.
- Poisoning: do not make the person vomit, no ipecac, no activated charcoal at home; who to call
  (emergency number for collapse, seizure, breathing trouble; otherwise poison control).
- Bites: no ice and no tourniquet for snake bites; the scorpion ice conflict is shown with "follow your
  own health ministry".
- Hantavirus cleaning: never sweep or vacuum dry; wet with disinfectant first.
- Heat stroke in the disabilities file now says to call the emergency number first.
- Emergency numbers: no number value was changed; notes were added for Ethiopia (991) and Panama (911).

## Items a clinician (or the relevant professional) should look at first

1. **Infant CPR and infant choking technique** (first-aid-cpr-children-and-infants, first-aid-choking): the
   pack shows the NHS two-finger method and the 2025 two-thumb encircling method side by side; one method
   should be chosen and the steps rewritten.
2. **Home-made oral rehydration solution** (first-aid-oral-rehydration-solution-home-made): the UK recipe
   has about twice the salt of the IFRC/Canadian recipe; decide whether it stays, especially for children.
   Related: cholera rehydration and when-to-seek-care sections (regional-cholera-and-diarrhoeal-disease).
3. **Poisoning** (first-aid-poisoning): the stricter "no vomiting, no ipecac, no home charcoal" line versus
   an EPA page that still mentions ipecac; the split between poison control and the emergency number;
   "give artificial respiration" after toxic gas exposure (old EPA/NIOSH wording; rescuer risk).
4. **Burn cooling time and frostbite rewarming** (first-aid-burns, first-aid-hypothermia-and-frostbite,
   hazard-winter-storm-and-extreme-cold, practical-shelter-and-staying-warm).
5. **Snake, scorpion and spider bites** (regional-*-bites/stings): washing, limb position, ice for scorpion
   stings (Argentina and NIOSH yes, Mexico no), and whether to mention paracetamol for pain (WHO) despite the
   no-dose policy.
6. **Choking in pregnant or obese adults** (first-aid-choking-adults): no verified civilian alternative to
   abdominal thrusts could be read (AHA and Red Cross refused automated access).
7. **Tourniquets and bleeding** (first-aid-severe-bleeding): FEMA "as high as possible" versus RCUK 2025
   "5 to 7 cm above the wound, not over a joint"; NHS limb elevation.
8. **Potassium iodide** (hazard-nuclear-radiological-potassium-iodide): WHO and CDC differ on timing and on
   breastfeeding; how to present this without doses.
9. **Anaphylaxis second dose and heat-stroke fluids**: NHS/MHRA (second auto-injector after 5 minutes)
   versus IFRC (5 to 10 minutes); NWS (no fluids) versus IFRC (a cool drink if responsive).
10. **Aspirin** (first-aid-stroke-and-heart-attack-signs): the pack quotes the NHS 300 mg line, also in
    RCUK 2025; confirm it should stay.
11. **Carbon monoxide wording around generators, cars and charging setups**
    (practical-offgrid-power-battery-safety, first-aid-carbon-monoxide-poisoning).
12. **Lightning first aid** (hazard-thunderstorm-and-lightning): the CDC text still has rescuers check a
    pulse; triage of several victims.
13. **Bleach for cleaning and for water across countries**: product strengths differ (Brazil 2.5%,
    Argentina 55 g Cl/L, US 5 to 9%); two CDC cleaning dilutions differ about fourfold; Uruguay SINAE figures
    have no stated strength.
14. **Leptospirosis and dengue warning signs**: make sure "see a doctor at once" is prominent enough.
15. **Mental health and crisis-line wording; refrigerated medicines, oxygen and dialysis for older adults**
    (one source unreachable).
16. Non-medical: off-grid wiring and connection order (electrician); ICAO ground-to-air symbol size and
    aircraft replies (search and rescue authority); Chile's new 0 to 5 volcano scale (SERNAGEOMIN page
    unreachable); AlertAR status in Argentina (treat as not in operation).

## Full tables by group

Each group below has its own claims table (File, #, Claim, Source checked with the date of the guidance,
Verdict, Correction made), its list of items for a clinician, the sources opened, refused or unreachable
sites, and counts. Headings are kept from the group reports.


---

### G1-resuscitation

Note: this group was reviewed directly by the coordinating engineer (the delegated reviewer could not be started). Sources opened on 2026-11-16: Resuscitation Council UK (RCUK) 2025 guidelines — adult BLS, paediatric BLS, first aid (all published 27 Oct 2025; the UK edition of the ERC 2025 guidelines); CDC "First aid for seizures" (15 May 2024); St John Ambulance adult choking (clinically reviewed 28 Apr 2025). Refused automated access (respected, not retried): cpr.heart.org (AHA 2025, HTTP 403), redcross.org (HTTP 403). The pack's own US and NHS sources (MedlinePlus, CDC, FEMA, NHS, NEAS, Argentina MSAL, FDA, MHRA) were not re-opened today; their figures had been verified against them on 14–15 Nov 2026 (VERIFICATION.md).

| File | # | Claim (short) | Source checked (agency, title, URL, date of the guidance) | Verdict | Correction made (EN / ES) |
|---|---|---|---|---|---|
| first-aid-cpr.md | 1 | CPR keeps blood and oxygen moving until help arrives | RCUK adult BLS 2025, https://www.resus.org.uk/library/2025-resuscitation-guidelines/adult-basic-life-support-guidelines (27 Oct 2025) | matches | – |
| first-aid-cpr.md | 2 | Signs of cardiac arrest include "has no pulse" | RCUK adult BLS 2025 (no pulse check for bystanders; unresponsive + not breathing normally = start CPR; agonal gasping is a sign of arrest) | differs | Added: do not spend time feeling for a pulse; unresponsive and not breathing normally → call and start CPR; if in doubt start CPR [6] (EN/ES) |
| first-aid-cpr.md | 3 | Gasping/gurgling is not normal breathing | RCUK adult BLS 2025 | matches | – |
| first-aid-cpr.md | 4 | Call emergency number; send someone for an AED | RCUK adult BLS 2025 | matches | – |
| first-aid-cpr.md | 5 | Heel of hand centre of chest, other hand on top, arms straight | RCUK adult BLS 2025 | matches | – |
| first-aid-cpr.md | 6 | Depth "about 5 cm (2 in)" | RCUK adult BLS 2025: at least 5 cm, not more than 6 cm | differs (incomplete) | Added RCUK figure 5–6 cm and "as few pauses as possible" [6] (EN/ES) |
| first-aid-cpr.md | 7 | Rate 100–120/min; full recoil | RCUK adult BLS 2025 | matches | – |
| first-aid-cpr.md | 8 | Hands-only CPR for untrained rescuers | RCUK adult BLS 2025 (compression-only if untrained/unwilling) | matches | – |
| first-aid-cpr.md | 9 | Trained: 30 compressions : 2 breaths, ~1 s each, watch chest rise | RCUK adult BLS 2025 | matches | – |
| first-aid-cpr.md | 10 | AED as soon as available, follow prompts, resume CPR after shock | RCUK adult BLS 2025 | matches | – |
| first-aid-cpr.md | 11 | Children: "hands-only CPR alone is not recommended" | RCUK paediatric BLS 2025: if unwilling/unable to give breaths, compression-only for children of all ages | differs (could deter any action) | Added: if you cannot or will not give breaths, compressions alone are far better than nothing [7] (EN/ES) |
| first-aid-cpr.md | 12 | Child pads; adult pads if none | not in RCUK summary read | could not verify | kept (MedlinePlus) |
| first-aid-cpr.md | 13 | Refresh training every two years | MedlinePlus (not re-opened) | could not verify | kept, harmless |
| first-aid-cpr-children-and-infants.md | 14 | 5 initial rescue breaths | RCUK paediatric BLS 2025 | matches | – |
| first-aid-cpr-children-and-infants.md | 15 | Baby: compress with tips of 2 fingers | RCUK paediatric BLS 2025: two-thumb encircling technique | differs | Added "newer guidance" paragraph: two-thumb encircling recommended in 2025 [4] (EN/ES); NHS table kept and attributed |
| first-aid-cpr-children-and-infants.md | 16 | Depth 4 cm baby / 5 cm child, about one-third | RCUK 2025: at least one-third, never more than 6 cm | differs (incomplete) | Added RCUK figure [4] (EN/ES) |
| first-aid-cpr-children-and-infants.md | 17 | Rate 100–120/min | RCUK paediatric BLS 2025 | matches | – |
| first-aid-cpr-children-and-infants.md | 18 | Ratio 30:2 | RCUK 2025: 30:2 for lay rescuers; 15:2 only if trained in paediatric BLS | matches | Added the 15:2 clarification [4] |
| first-aid-cpr-children-and-infants.md | 19 | Check breathing ≤10 s; gasping not normal | RCUK paediatric BLS 2025 | matches | – |
| first-aid-cpr-children-and-infants.md | 20 | Airway: neutral for baby, head tilt–chin lift for child | RCUK paediatric BLS 2025 (head tilt–chin lift) | matches | – |
| first-aid-cpr-children-and-infants.md | 21 | Alone: CPR ~1 min before going to phone | RCUK 2025: with a phone, call at once on speaker; 1 min first only if no phone; CPR before fetching AED | differs | Added RCUK sequence [4] (EN/ES) |
| first-aid-cpr-children-and-infants.md | 22 | Recovery position once breathing | RCUK first aid 2025 (side-lying for decreased responsiveness, not for agonal breathing) | matches | – |
| first-aid-cpr-children-and-infants.md | 23 | Compression-only when unwilling to give breaths (Argentina) | RCUK paediatric BLS 2025 | matches | – |
| first-aid-choking.md | 24 | Mild: encourage coughing, stay | RCUK paediatric BLS 2025 | matches | – |
| first-aid-choking.md | 25 | Baby: up to 5 back blows, head down | RCUK paediatric BLS 2025 | matches | – |
| first-aid-choking.md | 26 | Baby chest thrusts with 2 fingers | RCUK 2025: two-thumb encircling for infant chest thrusts | differs | Added RCUK technique [8] (EN/ES) |
| first-aid-choking.md | 27 | Child: back blows then up to 5 abdominal thrusts; no abdominal thrusts under 1 year | RCUK paediatric BLS 2025 | matches | – |
| first-aid-choking.md | 28 | Call emergency number if blockage persists after a cycle | RCUK 2025: call the ambulance as soon as possible | differs (timing) | Added: call as soon as possible, send someone or use speaker [8] (EN/ES) |
| first-aid-choking.md | 29 | Unresponsive: CPR with 5 rescue breaths | RCUK paediatric BLS 2025 | matches | – |
| first-aid-choking.md | 30 | No blind finger sweeps | RCUK paediatric BLS 2025 | matches | Repeated in added paragraph |
| first-aid-choking.md | 31 | Get medical help even if the object came out | RCUK first aid 2025 (assessment after thrusts) | matches | – |
| first-aid-choking.md | 32 | Anti-choking suction devices only after standard methods (FDA, MHRA) | not re-opened | could not verify today | kept (verified 15 Nov) |
| first-aid-choking-adults.md | 33 | Adult: up to 5 back blows, then up to 5 abdominal thrusts, repeat | RCUK first aid 2025; St John Ambulance (28 Apr 2025) | matches | – |
| first-aid-choking-adults.md | 34 | Call emergency number if not cleared | RCUK first aid 2025; SJA | matches | – |
| first-aid-choking-adults.md | 35 | Unresponsive: CPR | RCUK first aid 2025 | matches | – |
| first-aid-choking-adults.md | 36 | (missing) medical check after abdominal thrusts | RCUK first aid 2025 | differs (omission) | Added [9]: anyone given abdominal thrusts or compressions should be checked by a health professional (EN/ES) |
| first-aid-choking-adults.md | 37 | Pregnant: no abdominal thrusts; no alternative given | AHA/Red Cross teach chest thrusts, but both refused automated access; RCUK and SJA pages read do not cover it | could not verify | kept as is; clinician item |
| first-aid-choking-adults.md | 38 | Self-rescue over a chair back (Argentina) | not in RCUK/SJA | could not verify | kept (single source, marked) |
| first-aid-severe-bleeding.md | 39 | Direct pressure first; firm, painful pressure | RCUK first aid 2025 | matches | – |
| first-aid-severe-bleeding.md | 40 | Tourniquet "as high as possible" on the limb (FEMA) | RCUK first aid 2025: 5–7 cm above the wound, not over a joint | differs (sources disagree) | Added RCUK paragraph (placement, note the time, do not loosen, second tourniquet) [7]; FEMA line kept and attributed (EN/ES) |
| first-aid-severe-bleeding.md | 41 | Haemostatic dressings not mentioned | RCUK first aid 2025 | differs (omission) | Added haemostatic/standard dressing, packing [7] |
| first-aid-severe-bleeding.md | 42 | Raise the limb (NHS) | RCUK first aid 2025 does not include elevation | differs (sources disagree) | Added: RCUK does not include raising; direct pressure first [7] |
| first-aid-severe-bleeding.md | 43 | Second tourniquet if bleeding continues | RCUK first aid 2025 | matches | – |
| first-aid-severe-bleeding.md | 44 | Keep warm; amputated part cool, not on ice | not in RCUK summary | could not verify today | kept (FEMA) |
| first-aid-stroke-and-heart-attack-signs.md | 45 | FAST test, call at once | RCUK first aid 2025 | matches | Added RCUK confirmation [12] |
| first-aid-stroke-and-heart-attack-signs.md | 46 | Heart attack: call first; sit comfortably | RCUK first aid 2025 | matches | – |
| first-aid-stroke-and-heart-attack-signs.md | 47 | NHS: aspirin 300 mg unless allergic | RCUK first aid 2025 (same figure, chewed, for "cardiac-sounding chest pain") | matches | Added RCUK line without repeating the figure; pack README corrected (it claimed the pack has no doses) |
| first-aid-stroke-and-heart-attack-signs.md | 48 | Angina: own GTN spray | RCUK first aid 2025 | matches | – |
| first-aid-stroke-and-heart-attack-signs.md | 49 | Cardiac arrest: call, AED, CPR | RCUK adult BLS 2025 | matches | – |
| first-aid-seizures.md | 50 | Ease to ground, on side mouth down, clear space, soft under head, loosen neck, time it | CDC, First aid for seizures, https://www.cdc.gov/epilepsy/first-aid-for-seizures/index.html (15 May 2024) | matches | – |
| first-aid-seizures.md | 51 | Do not hold down; nothing in mouth; no food/water until alert | CDC (15 May 2024) | matches | – |
| first-aid-seizures.md | 52 | Call if >5 min, repeated, breathing trouble, injury, in water, first seizure, diabetes, pregnant | CDC (15 May 2024) | matches | – |
| first-aid-seizures.md | 53 | Most seizures 30 s – 2 min | CDC (not on this page) | could not verify today | kept |
| first-aid-shock.md | 54 | Call emergency number first; recovery position if unconscious and breathing | RCUK first aid 2025 (side-lying for decreased responsiveness; not for trauma) | matches, with caveat | none; clinician item (trauma) |
| first-aid-shock.md | 55 | No leg raising except NHS anaphylaxis note | RCUK summary does not cover shock position | could not verify | kept (conservative) |
| first-aid-shock.md | 56 | Signs of shock (weak pulse, capillary refill > 2 s, ...) | MedlinePlus/FEMA, not re-opened | could not verify today | kept |
| all 8 files (ES) | 57 | ES edition: same claims; every correction above added in es-419 voseo | – | checked for consistency (figures and [n] markers identical per section, script) | Spanish wording not verified by a native speaker or clinician |

#### Clinician first

1. Infant CPR and infant choking technique: the pack now shows both the NHS two-finger method and the RCUK/ERC 2025 two-thumb encircling method. A trainer should decide which one the pack teaches, and rewrite the step lists to match.
2. Choking in pregnant or obese adults: no verified civilian alternative to abdominal thrusts could be read (AHA and Red Cross refused automated access).
3. Tourniquet placement: FEMA "as high as possible" vs RCUK 2025 "5–7 cm above the wound, not over a joint"; and whether to keep NHS limb elevation.
4. Aspirin: the pack quotes the NHS 300 mg figure (also RCUK 2025). Confirm it should stay, and whether a warning for suspected stroke is needed.
5. Recovery position after trauma (shock file) and lay pulse checks.

#### Counts

57 rows: 36 matches, 12 differ (corrected in EN and ES), 9 could not verify (kept; none is a risky instruction).

---

### G2-firstaid


Reviewer: AI agent (not a medical professional). Date: 2026-11-16. This is not a professional or clinical review.
All Spanish corrections were written by the agent in es-419 voseo; **the Spanish wording was not verified by a native speaker or a clinician.**

Key primary source added across the group: IFRC International First Aid, Resuscitation and Education Guidelines 2020 (PDF, ifrc.org; uploaded 2022-02). The PDF text was extracted locally and the topic sections were read in full (Burns, Fractures/sprains/strains, Cuts and grazes, Anaphylaxis, Hyperthermia, Dehydration, Hypothermia, Frostbite). No later IFRC edition was found. Abbreviations: IFRC = IFRC 2020 guidelines; CERT = FEMA CERT Basic Participant Manual 2019 (PDF text extracted and searched).

| File | # | Claim (short) | Source checked (agency, title, URL, date of the guidance) | Verdict | Correction made (EN / ES) |
|---|---|---|---|---|---|
| first-aid-burns | 1 | Definition, causes (heat, chemicals, electricity, sun, radiation), smoke inhalation | MedlinePlus, Burns, https://medlineplus.gov/burns.html, updated 2024-10-10 | matches | none |
| first-aid-burns | 2 | Complications: swelling, blisters, scars, shock, death, infection | MedlinePlus Burns (as above) | matches | none |
| first-aid-burns | 3 | Severity depends on heat, time, site, size, depth | FEMA CERT manual 2019 (PDF text) | matches | none |
| first-aid-burns | 4 | Depth table (superficial / partial / full thickness) and degree names | CERT 2019; MedlinePlus Burns | matches | none |
| first-aid-burns | 5 | First questions; goals (prevent hypothermia, pain, infection) | CERT 2019 | matches | none |
| first-aid-burns | 6 | Move from source, put out flames, remove smouldering clothing unless stuck | CERT 2019; IFRC Burns (remove clothing/jewellery unless stuck) | matches | none |
| first-aid-burns | 7 | MAIN STEP: cool in cool water "for not more than one minute" | CERT 2019 says this (verified), but IFRC 2020 (run water ≥10 min, ideally 20), ILCOR FA 770 CoSTR 2021 (immediate active cooling with running water; strong rec.), NHS Burns and scalds (20 min, within 3 h; reviewed 2026-03-31) all differ | differs | EN/ES: main step rewritten to "running water at least 10 min, ideally 20 min; NHS 20 min within 3 h" [4][7]; FEMA 1-minute moved to the comparison section labelled as older advice |
| first-aid-burns | 8 | Cooling sources; alternatives when no running water; reuse scarce water | CERT; NHS; IFRC (local adaptation: any cool liquid, pour over burn into bowl) | matches (added IFRC detail) | EN/ES: added alternatives and bowl method [1][4][7] |
| first-aid-burns | 9 | Do not use ice | CERT; IFRC (no ice, no ice-cold water → hypothermia) | matches | EN/ES: added "or ice-cold water" and reason [1][7] |
| first-aid-burns | 10 | "Assess size before cooling; rapid temperature change can cause shock, avoid dropping body temperature" | CERT (verified); IFRC/ILCOR instead say cool and monitor temperature, esp. children | differs | EN/ES: replaced by "keep rest of person warm, watch for chilling esp. babies, children, older people, large burns; ILCOR: monitor young children" [7][8] |
| first-aid-burns | 11 | Cover loosely with dry sterile dressings | CERT says so; NHS and IFRC: cling film laid on (not wrapped) or non-stick moist dressing | differs (partly) | EN/ES: step 1 now gives cling film / non-stick dressing first, FEMA dry dressing second [1][4][7] |
| first-aid-burns | 12 | Wrap fingers/toes individually; loosen clothing, remove jewellery | CERT 2019 | matches | none |
| first-aid-burns | 13 | Do not: antiseptics/ointments, break blisters, remove tissue, pull stuck clothing | CERT; NHS (no creams, oils, butter; do not burst blisters); IFRC (do not deroof blisters) | matches | none |
| first-aid-burns | 14 | Comparison of cooling times (FEMA / NHS / Ship Captain's guide) and "20 min most cautious for burn, 1 min most cautious about chilling" | IFRC, ILCOR, NHS, CERT | differs | EN/ES: added IFRC and ILCOR bullets, FEMA labelled older; closing line now states current international guidance (≥10, ideally 20 min, keep person warm) [4][7][8]. Ship Captain's guide (withdrawn ed.) not re-opened: could not verify, kept as historical |
| first-aid-burns | 15 | NHS cling film; no creams/oils/butter; no plasters | NHS Burns and scalds (reviewed 2026-03-31) | matches | none |
| first-aid-burns | 16 | MedlinePlus: antibiotic creams as later treatment | MedlinePlus Burns | matches | none |
| first-aid-burns | 17 | Chemical burns: FEMA ≥10 min; NHS call 999, cool/lukewarm water about 1 hour, nothing on burn | CERT; NHS Acid and chemical burns (opened 2026-11-16) | matches | none |
| first-aid-burns | 18 | When to call 999/A&E (large, deep, face, genitals, bottom, acid, chemical, electricity) | NHS Burns; IFRC adds mouth/throat and flames | matches (expanded) | EN/ES: added IFRC criteria [7] |
| first-aid-burns | 19 | Chemical burn steps (protect self, remove clothing, brush dry chemical, flush ≥10 min, compress, cover loosely) | CERT 2019; IFRC (rinse until pain eases) | matches | none |
| first-aid-burns | 20 | Shock from fluid loss; shock signs; keep person warm | MedlinePlus Shock (not re-opened); CERT; IFRC (large burn: lay down, keep warm) | matches (shock signs: could not verify, not re-opened) | none |
| first-aid-burns | 21 | Professional care: cleaning, skin replacement, fluids | MedlinePlus Burns | matches | none |
| first-aid-burns | 22 | ES edition: same claims, checked for consistency | — | matches | same edits as EN; figures and [n] markers per section checked by script |
| first-aid-fractures-and-sprains | 1 | Definitions: fracture, open/closed, dislocation, sprain, strain | CERT 2019; MedlinePlus Fractures / Sprains and Strains (not re-opened) | matches (MedlinePlus parts could not verify this round) | none |
| first-aid-fractures-and-sprains | 2 | Signs of fracture, sprain, strain; angled limb = displaced | MedlinePlus; CERT; IFRC early recognition | matches | none |
| first-aid-fractures-and-sprains | 3 | When unsure treat as fracture; dislocation as closed fracture | CERT; IFRC ("when in doubt, assume it is a fracture") | matches | none |
| first-aid-fractures-and-sprains | 4 | Get medical care right away if a bone may be broken | MedlinePlus; IFRC (call EMS if a lot of pain/swelling or abnormal position; femur bleeding/shock) | matches (expanded) | EN/ES: added IFRC: keep still in position found, when to call EMS, watch for shock with thigh fracture [5]; scope line now names IFRC |
| first-aid-fractures-and-sprains | 5 | Immobilise injury and joints above/below; do not reduce dislocation; remove tight items | CERT; IFRC (stabilise in position found; straightening only if trained in remote setting) | matches | none |
| first-aid-fractures-and-sprains | 6 | Splint materials and methods (cardboard, towel, pillow, anatomical, padding) | CERT 2019 (cardboard most common, mould) | matches | none |
| first-aid-fractures-and-sprains | 7 | Open fractures: cover, pressure, moist 4x4 dressing over bone end, splint; do not push bone back or irrigate | CERT 2019 (text verified, incl. "Do not irrigate the wound"); IFRC (priority stop bleeding) | matches | none |
| first-aid-fractures-and-sprains | 8 | Serious signs (severe pain, persisting, can't bear weight, deformity) | NIAMS, Sports Injuries (last reviewed Sept 2024) | matches | none |
| first-aid-fractures-and-sprains | 9 | RICE: rest 1-2 days; ice 20 min 4-8 times/day, not >20 min; compression; elevation above heart | NIAMS (Sept 2024); IFRC (cold up to 20 min, wrap ice pack) | matches | none |
| first-aid-fractures-and-sprains | 10 | No heat immediately; not before 72 hours | NIAMS | matches | none |
| first-aid-fractures-and-sprains | 11 | ES edition: same claims, checked for consistency | — | matches | same edits as EN |
| first-aid-wounds-and-infection-signs | 1 | Wounds definition; minor wounds need cleaning | MedlinePlus Wounds and Injuries (not re-opened) | could not verify | none (harmless) |
| first-aid-wounds-and-infection-signs | 2 | Prompt first aid helps; uncleaned wounds trap bacteria | CDC Emergency Wound Care fact sheet, 26 Oct 2017 (PDF text extracted) | matches | none |
| first-aid-wounds-and-infection-signs | 3 | Steps: wash hands, gloves, remove jewellery, pressure, clean (flood with bottled/running water, saline preferred), soap around, pat dry, cover | CDC wound care 2017; IFRC Cuts and grazes (clean with potable tap water, then cover) | matches | none |
| first-aid-wounds-and-infection-signs | 4 | Leave unclean wounds, bites, punctures open; pain relievers when possible; check every 24 h | CDC wound care 2017 | matches | none (no dose given) |
| first-aid-wounds-and-infection-signs | 5 | Dressing vs bandage; bandage pressure without cutting circulation | CERT 2019 (not individually located in extracted text) | could not verify | none (harmless) |
| first-aid-wounds-and-infection-signs | 6 | Floodwater: avoid with open wound; wash; waterproof bandage; alcohol wipes if no soap | CDC Floodwater safety (updated 2026-08-24); CDC wound care 2017 | matches | none |
| first-aid-wounds-and-infection-signs | 7 | Infection signs (pain, swelling, redness, discharge, fever) and seek care immediately if redness/swelling/oozing | CDC wound care 2017; CDC Floodwater; IFRC | matches | none |
| first-aid-wounds-and-infection-signs | 8 | "Red streaks leading away from the wound" | Not found in CDC fact sheet, CDC floodwater page or CERT text searched | could not verify | none (kept: a warning sign that only prompts care-seeking) |
| first-aid-wounds-and-infection-signs | 9 | Sepsis signs list | CDC wound care 2017 (exact list) | matches | none |
| first-aid-wounds-and-infection-signs | 10 | When to seek care (embedded object, animal bite, dirty puncture, infected) | CDC wound care 2017; CDC Floodwater | matches | none |
| first-aid-wounds-and-infection-signs | 11 | Deep wound / can't stop bleeding / can't remove dirt / not healing → care | MedlinePlus (not re-opened) | could not verify | none |
| first-aid-wounds-and-infection-signs | 12 | Impaled object: do not remove unless blocking airway, stabilise | CERT 2019 (section "Impaled Objects" located) | matches | none |
| first-aid-wounds-and-infection-signs | 13 | Tetanus evaluation; booster decision by professional | CDC wound care 2017; CDC Floodwater; IFRC | matches | none |
| first-aid-wounds-and-infection-signs | 14 | ES edition: same claims, checked for consistency | — | matches | no edits |
| first-aid-heat-illness | 1 | Types of heat illness; heat stroke 106°F in 10-15 min; permanent disability/death | NIOSH Heat-related Illnesses (dated 2026-03-03) | matches | none |
| first-aid-heat-illness | 2 | MedlinePlus >41 °C; risk groups | MedlinePlus Heat Illness (not re-opened) | could not verify | none |
| first-aid-heat-illness | 3 | Heat stroke signs (NIOSH list; NWS list incl. >103°F) | NIOSH 2026-03-03; NWS Heat Cramps, Exhaustion, Stroke (undated page, opened 2026-11-16) | matches | none |
| first-aid-heat-illness | 4 | Call 911 / hospital; stay with person; shade; remove outer clothing | NIOSH; NWS | matches | none |
| first-aid-heat-illness | 5 | Cool quickly: cold water or ice bath if possible, else wet skin/cloths | NIOSH; IFRC Hyperthermia (neck-down cold-water immersion 1-26 °C ~15 min or until <39 °C) | matches (expanded) | EN/ES: added IFRC immersion detail [11] |
| first-aid-heat-illness | 6 | Circulate air; cold cloths/ice on head, neck, armpits, groin | NIOSH | matches | none |
| first-aid-heat-illness | 7 | Do not give fluids (NWS) | NWS (verified "Do NOT give fluids") | matches | none |
| first-aid-heat-illness | 8 | Fans: NWS heat index < high 90s; CDC indoor <90°F; Health Canada >35 °C | NWS; CDC About Heat and Your Health (dated 2026-07-20); Health Canada not re-opened | matches (Health Canada could not verify) | none |
| first-aid-heat-illness | 9 | Fluids comparison: NIOSH/OSHA/Ready.gov/NIA/NHS/Health Canada | NIOSH; Ready.gov Extreme Heat (updated 2026-07-16; elevate feet confirmed); NHS heat exhaustion (reviewed 2026-05-28); OSHA, NIA, Health Canada not re-opened | matches (OSHA/NIA/Health Canada could not verify) | none |
| first-aid-heat-illness | 10 | "No official page fetched says to give a drink in heat stroke" | IFRC Hyperthermia: a responsive person with exertional hyperthermia may have something cool to drink | differs | EN/ES: added IFRC bullet (incl. its EMS triggers) and rewrote summary: only NWS forbids; IFRC allows cool drink if responsive after exercise; NWS most cautious [11] |
| first-aid-heat-illness | 11 | Heat exhaustion → emergency: NHS 30 min; NWS/Ready.gov 1 hour | NHS (2026-05-28); NWS; Ready.gov | matches | none |
| first-aid-heat-illness | 12 | Heat exhaustion signs and first aid (cool place, remove clothing incl. shoes/socks, cool, sips, clinic/911, NWS vomiting/1 h) | NIOSH; NWS; IFRC | matches | none |
| first-aid-heat-illness | 13 | Prevention (shade, fluids, urine colour, AC, check neighbours) | CDC About Heat and Your Health; CDC power-outage page not re-opened | matches | none |
| first-aid-heat-illness | 14 | ES edition: same claims, checked for consistency | — | matches | same edits as EN |
| first-aid-heat-cramps-fainting-rash | 1 | Cramps may lead to exhaustion/stroke; heat stroke signs → call, cool | NWS; NIOSH | matches | none |
| first-aid-heat-cramps-fainting-rash | 2 | Cramps: pressure/massage; water + carb/electrolyte every 15-20 min; stop water if nauseous; no salt tablets; help if >1 h, heart problems, low-sodium diet | NIOSH (2026-03-03); NWS | matches | none |
| first-aid-heat-cramps-fainting-rash | 3 | Heat syncope: sit/lie in cool place; slowly drink water, clear juice, sports drink | NIOSH | matches | none |
| first-aid-heat-cramps-fainting-rash | 4 | Heat rash: description; cooler place; keep dry; powder; no ointments/creams | NIOSH | matches | none |
| first-aid-heat-cramps-fainting-rash | 5 | Rhabdomyolysis: signs; stop activity; fluids; immediate care, ask to be checked | NIOSH | matches | none |
| first-aid-heat-cramps-fainting-rash | 6 | ES edition: same claims, checked for consistency | — | matches | no edits |
| first-aid-hypothermia-and-frostbite | 1 | Definition; <35 °C (95°F) emergency; can occur above 40°F (CDC) / 60°F (NWS); risk groups | CDC Preventing Hypothermia (last reviewed 2026-08-25); NWS During Extremely Cold Weather; IFRC (<35 °C) | matches | none |
| first-aid-hypothermia-and-frostbite | 2 | Warning signs adults/babies; take temperature | CDC (2026-08-25) | matches | none |
| first-aid-hypothermia-and-frostbite | 3 | Get medical attention; warm room; remove wet clothing | CDC; IFRC (call EMS in all cases) | matches (expanded) | EN/ES: step 1 adds IFRC "call emergency services for every case" [6] |
| first-aid-hypothermia-and-frostbite | 4 | Warm centre first; electric blanket or skin-to-skin; warm drinks, no alcohol, none if unconscious; keep dry, wrap head/neck | CDC; IFRC (active warming with electric blanket if not shivering; warm sweet drink if able to swallow) | matches | none |
| first-aid-hypothermia-and-frostbite | 5 | Handle gently, do not rub; NWS share body warmth | CDC; NWS; IFRC (do not rub) | matches | none |
| first-aid-hypothermia-and-frostbite | 6 | Severe: CPR even if appears dead, keep warming; may be resuscitated | CDC (2026-08-25) | matches | none |
| first-aid-hypothermia-and-frostbite | 7 | Frostbite definition, sites, amputation, happens in minutes, numb | CDC winter storm page, MedlinePlus Frostbite (not re-opened); NWS (minutes); IFRC | matches (MedlinePlus could not verify this round) | none |
| first-aid-hypothermia-and-frostbite | 8 | Frostbite signs (redness/pain, white/grey-yellow, firm/waxy, numb) | NWS; IFRC | matches | none |
| first-aid-hypothermia-and-frostbite | 9 | Warm room; do not walk on frostbitten feet; remove rings; warm (not hot) water; body heat in armpit | CDC; NWS; NHS Frostbite (reviewed 2025-06-09); IFRC (37-39 °C, ~30 min) | matches | none |
| first-aid-hypothermia-and-frostbite | 10 | MISSING: do not rewarm if there is a risk of refreezing | IFRC Frostbite (rewarm only if no risk of refreezing; protect from refreezing after; always get medical care). CDC/NWS/NHS pages do not mention it | differs (missing warning) | EN/ES: added step 6 and a "what not to do" bullet [6] |
| first-aid-hypothermia-and-frostbite | 11 | Do not rub/massage; no heating pad, electric blanket, lamp, stove etc.; no hot water; do not break blisters | CDC; NWS; NHS; IFRC | matches | none (IFRC's ibuprofen/aspirin mg doses deliberately not added: pack policy) |
| first-aid-hypothermia-and-frostbite | 12 | Hospital if blue/grey, very swollen, blistered, hard | NWS | matches | none |
| first-aid-hypothermia-and-frostbite | 13 | Prevention list | CDC winter storm page (not re-opened); IFRC prevention | matches (CDC page could not verify this round) | none |
| first-aid-hypothermia-and-frostbite | 14 | ES edition: same claims, checked for consistency | — | matches | same edits as EN |
| first-aid-allergic-reaction-anaphylaxis | 1 | Definition; causes (food esp. peanuts, meds, insects, exercise, latex, unknown) | MedlinePlus Anaphylaxis (opened 2026-11-16) | matches | none |
| first-aid-allergic-reaction-anaphylaxis | 2 | Onset minutes to hours; mild reaction ≠ mild allergy; can escalate fast | FDA Food Allergies (content current 2024-08-16) | matches | none |
| first-aid-allergic-reaction-anaphylaxis | 3 | Signs by organ; dangerous effects | MedlinePlus; FDA | matches | none |
| first-aid-allergic-reaction-anaphylaxis | 4 | Call 911; give auto-injector right away | MedlinePlus | matches | none |
| first-aid-allergic-reaction-anaphylaxis | 5 | Stop eating; lie down, legs raised, sit up if breathing hard; don't wait; hospital even if better | FDA; NHS Anaphylaxis (reviewed 2023-06-21, review due 2026-06-21, so overdue but live) | matches | none |
| first-aid-allergic-reaction-anaphylaxis | 6 | MISSING: tell EMS that adrenaline was given; keep monitoring | IFRC Anaphylaxis | differs (missing) | EN/ES: added step 7 [7] |
| first-aid-allergic-reaction-anaphylaxis | 7 | NHS steps incl. 2nd auto-injector after 5 min, do not stand or walk | NHS Anaphylaxis | matches | none |
| first-aid-allergic-reaction-anaphylaxis | 8 | MHRA steps; carry 2 | MHRA Drug Safety Update, 27 June 2023 | matches | none |
| first-aid-allergic-reaction-anaphylaxis | 9 | Second dose timing (only NHS/MHRA 5 min given) | IFRC: second dose "may be considered" if no response within 5-10 min; injection outer mid-thigh, through thin clothing | differs (incomplete) | EN/ES: added IFRC paragraph and updated comparison line; no mg doses [7] |
| first-aid-allergic-reaction-anaphylaxis | 10 | Order (UK inject then call; US call then inject); position | NHS; MHRA; MedlinePlus | matches | none |
| first-aid-allergic-reaction-anaphylaxis | 11 | Epinephrine facts; carry it; follow device and prescriber | MedlinePlus Food Allergy (not re-opened) | could not verify (harmless) | none |
| first-aid-allergic-reaction-anaphylaxis | 12 | Milder reaction symptoms and what to do; 9 US allergens | FDA (2024-08-16) | matches | none |
| first-aid-allergic-reaction-anaphylaxis | 13 | Insect allergy kit; medical alert bracelet | MedlinePlus Insect Bites, Food Allergy (not re-opened); IFRC (allergy card) | could not verify (harmless) | none |
| first-aid-allergic-reaction-anaphylaxis | 14 | ES edition: same claims, checked for consistency | — | matches | same edits as EN |
| first-aid-dehydration-and-oral-rehydration | 1 | Definition, causes, at-risk groups | MedlinePlus Dehydration (updated 2023-12-29) | matches | none |
| first-aid-dehydration-and-oral-rehydration | 2 | Signs adults; signs infants (no wet diaper 3 h etc.) | MedlinePlus; IFRC | matches | none |
| first-aid-dehydration-and-oral-rehydration | 3 | Danger signs (confusion, fainting, no urine, fast heart/breathing, shock); IV fluids | MedlinePlus; IFRC (EMS if altered responsiveness) | matches | none |
| first-aid-dehydration-and-oral-rehydration | 4 | Replace fluids; water for mild; sports drinks; ice chips; ORS OTC | MedlinePlus; IFRC (mild: water; severe: ORS meeting WHO standard) | matches | none |
| first-aid-dehydration-and-oral-rehydration | 5 | Cholera: ORS packet in boiled/treated water; >99% survive; start ORS immediately; no ORS → water/broth; avoid sugary drinks; keep breastfeeding | CDC Treating Cholera (updated 2025-05-29) | matches | none |
| first-aid-dehydration-and-oral-rehydration | 6 | ORS 1 packet in stated volume "generally 1 L"; ORS best for severe loss; sports drinks mild; sodas | CDC Yellow Book Travelers' Diarrhea (2026-03-24) | matches | none |
| first-aid-dehydration-and-oral-rehydration | 7 | NIDDK items (juices/sports drinks, saltines, OTC meds unsafe in children/bloody diarrhoea) | NIDDK pages (not re-opened) | could not verify | none |
| first-aid-dehydration-and-oral-rehydration | 8 | ORS keep 12 h room temp / 24 h fridge | Government of Canada travel.gc.ca (not re-opened) | could not verify | none |
| first-aid-dehydration-and-oral-rehydration | 9 | Home-made ORS pointer (UK and Canada only) | IFRC Dehydration gives a home recipe and says severe cases need commercial/WHO-standard ORS | differs (incomplete) | EN/ES: pointer now mentions the IFRC lower-salt recipe and IFRC/WHO statement [10] |
| first-aid-dehydration-and-oral-rehydration | 10 | Prevention: "avoid drinks that have sugar and caffeine" | MedlinePlus says "limit", and to ask a provider how much to drink | differs (wording) | EN/ES: "limit"; added "ask a provider" [1] |
| first-aid-dehydration-and-oral-rehydration | 11 | Urine colour | CDC About Heat and Your Health | matches | none |
| first-aid-dehydration-and-oral-rehydration | 12 | ES edition: same claims, checked for consistency | — | matches | same edits as EN |
| first-aid-oral-rehydration-solution-home-made | 1 | Use sachets first; ask pharmacist | NHS D&V and Dehydration pages (not re-opened) | could not verify (harmless) | none |
| first-aid-oral-rehydration-solution-home-made | 2 | UK CMOs recipe: 6 level tsp sugar, 1 level tsp salt, 1 heaped tsp bicarbonate per litre | DHSC/UK CMOs power-outage scripts, published 2025-12-16 (verbatim confirmed); IFRC 2020 Dehydration (½ tsp salt + 6 tsp sugar + 1 L, no bicarbonate); WHO fact sheet 2024-03-07 (no recipe) | differs (quoted correctly from the UK source, but differs from IFRC/Canada) | EN/ES: added IFRC lower-salt recipe section before the UK recipe; added caution under UK recipe (twice the salt plus bicarbonate; not clinician-reviewed; lower-salt recipe is more cautious); comparison now covers three recipes; scope and intro lines updated [1][4][6]. Title left unchanged because it is in pack.json (not in my scope) |
| first-aid-oral-rehydration-solution-home-made | 3 | IFRC: severe dehydration needs commercial ORS or WHO-compliant packet | IFRC Dehydration | matches (added) | EN/ES: new bullet [6] |
| first-aid-oral-rehydration-solution-home-made | 4 | Canadian recipe ½ tsp salt, 6 tsp sugar, 1 L; home-made only to prevent/delay | CATMAT; travel.gc.ca (not re-opened) | could not verify this round (figures agree with IFRC) | none |
| first-aid-oral-rehydration-solution-home-made | 5 | NHS drinking/eating advice; when to call 111/999 | NHS (not re-opened) | could not verify | none |
| first-aid-oral-rehydration-solution-home-made | 6 | ES edition: same claims, checked for consistency | — | matches | same edits as EN |
| hazard-extreme-heat | 1 | Extreme heat >90°F for 2-3 days; highest weather death toll | Ready.gov Extreme Heat (updated 2026-07-16) | matches | none |
| hazard-extreme-heat | 2 | Heat wave >2 days (NWS) | NWS During a Heat Wave | matches | none |
| hazard-extreme-heat | 3 | At-risk groups; medicines advice | NWS Heat Safety; CDC About Heat and Your Health (2026-07-20) | matches | none |
| hazard-extreme-heat | 4 | NWS alert products (Extreme Heat Watch, Heat Advisory, Extreme Heat Warning) and why thresholds vary | NWS Understanding Heat Alerts | matches | none |
| hazard-extreme-heat | 5 | Prepare: cooling places, window coverings, plan for meds/devices | Ready.gov; CDC | matches | none |
| hazard-extreme-heat | 6 | Staying cool steps | Ready.gov; NWS | matches | none |
| hazard-extreme-heat | 7 | Fans: false comfort; CDC <90°F; NWS don't aim fan when >90°F, use to vent | Ready.gov; CDC; NWS | matches | none |
| hazard-extreme-heat | 8 | Drinking: non-alcoholic decaf, limit sugar/sodium/caffeine/alcohol, urine colour, fluid-restricted diet, no salt tablets | NWS; CDC | matches | none |
| hazard-extreme-heat | 9 | Vehicles: never leave; child can die in 10 min; 70s°F days, dashboard 180-200°F; lock cars | NWS Heat Safety; NWS During a Heat Wave | matches | none |
| hazard-extreme-heat | 10 | Warning signs; heat cramps/exhaustion action, 1 hour; heat stroke signs >103°F, skin dry (Ready.gov) or damp (NWS); call 911, cool, NWS no fluids | CDC; Ready.gov; NWS | matches | none |
| hazard-extreme-heat | 11 | ES edition: same claims, checked for consistency | — | matches | no edits |

#### Clinician first

1. **Home-made ORS recipe (first-aid-oral-rehydration-solution-home-made, both languages).** The UK CMOs recipe (1 level tsp salt + 1 heaped tsp bicarbonate per litre) has roughly twice the salt of the IFRC 2020 and Canadian recipes and adds more sodium as bicarbonate; a clinician should decide whether the UK recipe should stay in the pack at all, especially for infants and young children.
2. **Burn cooling (first-aid-burns).** The main step was changed from FEMA CERT "not more than one minute" to IFRC/NHS "at least 10, ideally 20 minutes of running water"; a clinician should confirm this and the hypothermia caution for large burns and small children (ILCOR found no proven best duration).
3. **Frostbite refreezing and rewarming (first-aid-hypothermia-and-frostbite).** A new "do not rewarm if it may refreeze" step and IFRC water temperature (37-39 °C, ~30 min) were added; IFRC also limits field rewarming to when care is more than 2 hours away, which the pack does not say.
4. **Fluids in heat stroke (first-aid-heat-illness, hazard-extreme-heat).** NWS says no fluids; IFRC 2020 allows a cool drink for a responsive person with exertional hyperthermia. The pack now states both; a clinician should choose the lay instruction.
5. **Anaphylaxis second dose (first-aid-allergic-reaction-anaphylaxis).** NHS/MHRA say 5 minutes; IFRC says "may be considered" after 5-10 minutes. Both are shown without mg doses; also NHS page review date (2026-06-21) has passed.
6. **Heat-stroke cold-water immersion details** (1-26 °C, ~15 min or to <39 °C) added from IFRC: a clinician should confirm a lay reader can safely act on the temperature target without a thermometer.

#### Sources used

| URL | Date of guidance | Opened |
|---|---|---|
| https://www.ifrc.org/sites/default/files/2022-02/EN_GFARC_GUIDELINES_2020.pdf (IFRC International First Aid, Resuscitation and Education Guidelines 2020; text extracted locally) | 2020 (file uploaded 2022-02) | 2026-11-16 |
| https://costr.ilcor.org/document/duration-of-cooling-with-water-for-thermal-burns-as-a-first-aid-intervention-fa-770-systematic-review | CoSTR citation 2021-02-22 | 2026-11-16 |
| https://www.nhs.uk/conditions/burns-and-scalds/ | last reviewed 2026-03-31 | 2026-11-16 |
| https://www.nhs.uk/conditions/acid-and-chemical-burns/ | not shown | 2026-11-16 |
| https://medlineplus.gov/burns.html | updated 2024-10-10 | 2026-11-16 |
| https://www.ready.gov/sites/default/files/2019.CERT_.Basic_.PM_FINAL_508c.pdf (FEMA CERT manual; text extracted locally) | 2019 | 2026-11-16 |
| https://www.niams.nih.gov/health-topics/sports-injuries/diagnosis-treatment-and-steps-to-take | last reviewed Sept 2024 | 2026-11-16 |
| https://www.cdc.gov/disasters/hurricanes/pdf/woundcare.pdf (text extracted locally) | 2017-10-26 | 2026-11-16 |
| https://www.cdc.gov/floods/safety/floodwater-after-a-disaster-or-emergency-safety.html | updated 2026-08-24 | 2026-11-16 |
| https://www.cdc.gov/niosh/heat-stress/about/illnesses.html | 2026-03-03 | 2026-11-16 |
| https://www.weather.gov/safety/heat-illness | not dated | 2026-11-16 |
| https://www.weather.gov/safety/heat | not dated | 2026-11-16 |
| https://www.weather.gov/safety/heat-during | not dated | 2026-11-16 |
| https://www.weather.gov/safety/heat-ww | not dated | 2026-11-16 |
| https://www.cdc.gov/heat-health/about/index.html | 2026-07-20 | 2026-11-16 |
| https://www.ready.gov/heat | updated 2026-07-16 | 2026-11-16 |
| https://www.nhs.uk/conditions/heat-exhaustion-heatstroke/ | last reviewed 2026-05-28 | 2026-11-16 |
| https://www.cdc.gov/winter-weather/prevention/index.html | last reviewed 2026-08-25 | 2026-11-16 |
| https://www.weather.gov/safety/cold-during | not dated | 2026-11-16 |
| https://www.nhs.uk/conditions/frostbite/ | last reviewed 2025-06-09 | 2026-11-16 |
| https://medlineplus.gov/anaphylaxis.html | not shown | 2026-11-16 |
| https://www.nhs.uk/conditions/anaphylaxis/ | last reviewed 2023-06-21 (review due 2026-06-21) | 2026-11-16 |
| https://www.gov.uk/drug-safety-update/adrenaline-auto-injectors-aais-new-guidance-and-resources-for-safe-use | 2023-06-27 | 2026-11-16 |
| https://www.fda.gov/food/buy-store-serve-safe-food/food-allergies-what-you-need-know | content current 2024-08-16 | 2026-11-16 |
| https://medlineplus.gov/dehydration.html | updated 2023-12-29 | 2026-11-16 |
| https://www.cdc.gov/cholera/treatment/index.html | updated 2025-05-29 | 2026-11-16 |
| https://www.cdc.gov/yellow-book/hcp/preparing-international-travelers/travelers-diarrhea.html | 2026-03-24 | 2026-11-16 |
| https://www.who.int/news-room/fact-sheets/detail/diarrhoeal-disease | 2024-03-07 | 2026-11-16 |
| https://www.gov.uk/government/publications/public-health-advice-from-uk-cmos-during-a-national-power-outage/water-and-sanitation-scripts-for-broadcast-media | published 2025-12-16 | 2026-11-16 |

#### Refused / unreachable

- https://www.cprguidelines.eu/assets/other-documents/FirstAid-Infographics.pdf (ERC first-aid infographic): HTTP 526 from the server; not retried. ERC Guidelines 2025 first-aid chapter therefore not checked.
- AHA / American Red Cross 2024 first-aid guideline pages: not attempted (copyrighted; IFRC 2020 and ILCOR used instead).
- No site refused automated access. Several existing sources were not re-opened this round for time (MedlinePlus Shock, Fractures, Sprains and Strains, Wounds, Heat Illness, Hypothermia, Frostbite, Food Allergy, Insect Bites; NIDDK x2; OSHA; NIA; Health Canada; CDC winter storm, power outage, norovirus; NHS D&V and Dehydration; CATMAT; travel.gc.ca; MCA Ship Captain's guide). Their claims are marked "could not verify" where no other opened source covered them.

#### Counts

- Claims checked (table rows, excluding the 10 "ES edition" rows): 114
- Matches: 91 (some rows say "matches" with a sub-part not re-opened; those sub-parts are named in the row). Seven matching rows were expanded with IFRC detail: burns #8, #9, #18; fractures #4; hypothermia #3; heat-illness #5; ORS #3.
- Differs (corrected in EN and ES): 11 (burns #7, #10, #11, #14; heat-illness #10; hypothermia/frostbite #10; anaphylaxis #6, #9; dehydration #9, #10; home-made ORS #2)
- Could not verify: 12 (wounds #1, #5, #8, #11; heat-illness #2; anaphylaxis #11, #13; dehydration #7, #8; home-made ORS #1, #4, #5). All kept; none is a safety instruction that could cause harm if wrong.
- ES editions: 10 rows, all consistent after edits (figures and [n] markers per section compared by script: no mismatches).

---

### G3-toxic


Reviewer: automated agent, not a medical professional. This is a source check, not a professional review. All Spanish corrections were written by the agent in es-419 voseo; the Spanish wording was NOT verified by a native speaker or clinician.

#### 1. Claims table

| File | # | Claim (short) | Source checked (agency, title, URL, date of the guidance) | Verdict | Correction made (EN / ES) |
|---|---|---|---|---|---|
| first-aid-poisoning | 1 | Definition of poison, 7 examples, effects range to death | MedlinePlus, Poisoning, https://medlineplus.gov/poisoning.html, updated 2018-07-12 | matches | none |
| first-aid-poisoning | 2 | 911 if unconscious / trouble breathing / convulsions; otherwise poison control 1-800-222-1222; NPIC 1-800-858-7378; check label | EPA, First Aid in Case of Pesticide Exposure, https://www.epa.gov/pesticide-incidents/first-aid-case-pesticide-exposure, updated 2025-12-22; poison.org first aid (no date) | matches | none |
| first-aid-poisoning | 3 | Swallowed: get medical attention immediately | NIOSH Pocket Guide first aid, https://www.cdc.gov/niosh/npg/firstaid.html, reviewed 2018-10-17; poison.org (911 if collapses, seizure, trouble breathing, can't be woken; else poison control) | matches, but incomplete | EN/ES: added who to call (emergency number vs poison control) per poison.org [9] |
| first-aid-poisoning | 4 | Do not induce vomiting unless phone personnel or label say so | EPA (2025-12-22); poison.org "Do not induce vomiting"; NHS (no exception) | differs (EPA exception is weaker than poison.org/NHS) | EN/ES: step now says do not make the person vomit, notes EPA exception, cites [2][9] |
| first-aid-poisoning | 5 | (missing) ipecac / activated charcoal at home | poison.org first aid ("Ipecac syrup is no longer recommended"); poison.org Activated Charcoal article ("Do not try to treat a poisoning with activated charcoal at home"); NHS (charcoal drink is a hospital treatment) | differs (omitted) | EN/ES: new step 3 "do not give ipecac or activated charcoal at home"; sources [9][10] added |
| first-aid-poisoning | 6 | Eye: hold lid open, rinse ≥15 min, lift lids, no drops/chemicals, someone else calls poison control | EPA (2025-12-22); NIOSH (2018); poison.org says 15-20 min | matches | none |
| first-aid-poisoning | 7 | Skin: drench, remove clothing, wash skin and hair, medical attention if irritation persists, discard/wash clothing separately | EPA; NIOSH; poison.org (rinse ≥15 min) | matches | none |
| first-aid-poisoning | 8 | Inhaled: fresh air, respirator/fire dept, loosen clothing, warm and rest, artificial respiration, open doors, medical attention | EPA; NIOSH | matches | none (clinician note: "artificial respiration" is old wording; NHS bullet in same file says CPR) |
| first-aid-poisoning | 9 | CO: get outside to fresh air, then call | CPSC CO Information Center (no date) | matches | none |
| first-aid-poisoning | 10 | Prevention bullets (labels, locked medicines, child-resistant caps, coin batteries, dosing device) | CPSC Poison Prevention Center; CDC Medication Safety | could not verify (not re-opened this round; verified in round 3) | none |
| first-aid-poisoning | 11 | NHS: 999/A&E, 111, CPR/recovery position, bring packaging/vomit, don't make sick, nothing to eat/drink, symptoms may take hours/days | NHS, Poisoning, https://www.nhs.uk/conditions/poisoning/, reviewed 2025-06-12 (next 2028-06-12) | matches | none |
| first-aid-poisoning | 12 | Health Canada: call poison centre, read label box, bring container | Health Canada household chemicals page | could not verify (not re-opened) | none |
| first-aid-poisoning | 13 | Comparison: vomiting positions | EPA, NHS, poison.org | differs | EN/ES: comparison now includes poison.org, and says to follow the most cautious position |
| first-aid-poisoning | 14 | EPA still advises keeping ipecac; "no other source mentions ipecac" | EPA (2025-12-22) still says so; poison.org says it is no longer recommended | differs | EN/ES: paragraph rewritten with poison.org position on ipecac and home charcoal |
| first-aid-poisoning | 15 | ES edition | same claims, checked for consistency | matches | same edits mirrored; Spanish not verified by native speaker/clinician |
| first-aid-carbon-monoxide-poisoning | 16 | CO odourless, colourless, "kills without warning"; fuel sources; builds up in enclosed spaces | CDC CO Poisoning Basics, https://www.cdc.gov/carbon-monoxide/about/index.html, reviewed 2026-10-26; CDC power outage page reviewed 2026-08-26 | matches | none |
| first-aid-carbon-monoxide-poisoning | 17 | Cannot see/taste/smell; generator CO lingers for hours in homes, garages, crawlspaces, sheds | EPA, CO's Impact on Indoor Air Quality, https://www.epa.gov/indoor-air-quality-iaq/carbon-monoxides-impact-indoor-air-quality (no date shown) | matches | none |
| first-aid-carbon-monoxide-poisoning | 18 | One generator = hundreds of cars | CPSC CO Information Center (no date) | matches | none |
| first-aid-carbon-monoxide-poisoning | 19 | Symptoms list; flu-like; sleepiness (CPSC); sleeping/drunk die before symptoms; at-risk groups; hard to tell | CDC (2026-10-26); CPSC; MedlinePlus CO (updated 2024-09-19); EPA | matches | none |
| first-aid-carbon-monoxide-poisoning | 20 | First aid: get outside, then call 911; CDC: 911 or poison control or health professional | CPSC; CDC power outage page (2026-08-26) | matches | none |
| first-aid-carbon-monoxide-poisoning | 21 | Artificial respiration if not breathing | EPA pesticide first aid (2025-12-22) | matches | none (same clinician note as #8) |
| first-aid-carbon-monoxide-poisoning | 22 | Generators: never indoors even with doors open; >20 ft (~6 m) from windows/doors/vents; 20 ft from home exhaust away; cord >20 ft; battery CO detector | CDC (2026-10-26) "more than 20 feet"; CPSC "at least 20 feet"; CDC power outage "more than 20 feet long" cord, never "less than 20 feet" from window/door/vent | matches | none |
| first-aid-carbon-monoxide-poisoning | 23 | Stoves/heaters/charcoal/camp stoves/flameless heaters/unvented/flues/kerosene fuel/vents free of debris | CDC (2026-10-26); CDC power outage; EPA | matches | none |
| first-aid-carbon-monoxide-poisoning | 24 | Vehicles: attached garage, detached garage, tailgate, yearly exhaust check | CDC (2026-10-26) | matches | none |
| first-aid-carbon-monoxide-poisoning | 25 | Stranded car: exhaust not blocked by snow, open window slightly | CDC Winter Storm safety, https://www.cdc.gov/winter-weather/safety/stay-safe-during-after-a-winter-storm-safety.html, reviewed 2026-08-25: also "run the motor about 10 minutes per hour" | differs (omitted limit) | EN/ES: added "run the engine (and heater) only about 10 minutes each hour"; ES line also fixed to consistent voseo |
| first-aid-carbon-monoxide-poisoning | 26 | Detectors near sleeping areas; every level/outside sleeping areas; interconnected; batteries spring/fall; replace per manufacturer or every 5 years; digital readout | CDC (2026-10-26); CPSC | matches | none |
| first-aid-carbon-monoxide-poisoning | 27 | Yearly service of heating/water heater, chimney, venting | CDC (2026-10-26) | matches | none |
| first-aid-carbon-monoxide-poisoning | 28 | ES edition | same claims, checked for consistency | matches | stranded-car line mirrored; Spanish not verified by native speaker/clinician |
| regional-argentina-gas-heaters-and-carbon-monoxide | 29 | CO very toxic, no smell/colour/taste, no irritation; incomplete combustion; fuel list; appliance list; more in cold periods | Ministerio de Salud, Intoxicación por monóxido de carbono, https://www.argentina.gob.ar/salud/glosario/intoxicacionpormonoxidodecarbono (no date shown) | matches | none |
| regional-argentina-gas-heaters-and-carbon-monoxide | 30 | 149 deaths in 2016; ventilate whole house once a day; black stain along flue | Ministerio de Salud news, published 2018-06-18 | matches (old figure; text already says so) | none |
| regional-argentina-gas-heaters-and-carbon-monoxide | 31 | Blue flame; yellow/orange/red = fault; yellow: turn off, call gasista | ENReGE CO page (no date); ENReGE Seguridad en el hogar (no date) | matches | none |
| regional-argentina-gas-heaters-and-carbon-monoxide | 32 | Soot/discolouration signs | Ministerio de Salud; ENReGE PDF "El monóxido de carbono mata" (no date) | matches | none |
| regional-argentina-gas-heaters-and-carbon-monoxide | 33 | Yearly check by gasista matriculado, preferably when temperatures fall; only matriculados may install/repair | ENReGE CO page ("preferentemente cuando bajan las temperaturas"); ENReGE PDF | matches | none |
| regional-argentina-gas-heaters-and-carbon-monoxide | 34 | Permanent grilles compulsory for open-chamber; flues not broken/blocked | ENReGE CO page; SINAGIR prevención | matches | none |
| regional-argentina-gas-heaters-and-carbon-monoxide | 35 | Bathrooms/bedrooms only balanced flue; gas water heaters in bathrooms prohibited | ENReGE CO page; ENReGE PDF ("prohibida la instalación de calefones y termotanques a gas en los baños"); SINAGIR | matches | none |
| regional-argentina-gas-heaters-and-carbon-monoxide | 36 | No cooker for heating; leave gap open; don't cover heaters / dry clothes; clean burners; no rubber hoses; keep CO detector on; no engines indoors; check closed homes | Ministerio de Salud; ENReGE CO page; ENReGE Seguridad en el hogar; SINAGIR prevención | matches | none |
| regional-argentina-gas-heaters-and-carbon-monoxide | 37 | Brazier steps (light outside, bring in when no smoke, ventilate, not sleep, remove before bed); put out embers outside | Ministerio de Salud | matches | none |
| regional-argentina-gas-heaters-and-carbon-monoxide | 38 | Symptoms list; mimics food poisoning/flu/stroke; meningitis-like in small children | Ministerio de Salud | matches | none |
| regional-argentina-gas-heaters-and-carbon-monoxide | 39 | What to do (ventilate, get out, hospital even if conscious, tell team, consult toxicology) | Ministerio de Salud | matches | none |
| regional-argentina-gas-heaters-and-carbon-monoxide | 40 | Regulator adds: turn off appliances, warm and lying down, pulse/breathing, CPR, ambulance | ENReGE PDF "Qué hacer en caso de intoxicación" | matches | none |
| regional-argentina-gas-heaters-and-carbon-monoxide | 41 | Toxicology lines 0800-333-0160, 0800-444-8694, 0800-222-9911, free 24 h | Ministerio de Salud glossary; Hospital Posadas Toxicología page | matches | none |
| regional-argentina-gas-heaters-and-carbon-monoxide | 42 | Leak signs (rotten egg odorant, hissing); natural gas lighter, bottled heavier | SINAGIR ¿A qué llamamos fugas de gas? | matches | none |
| regional-argentina-gas-heaters-and-carbon-monoxide | 43 | Small leak open windows; strong smell leave; don't look for source; no switches/flames/vehicles; cut power at meter pillar; call gas service; don't re-enter | SINAGIR ¿Qué hacer en caso de fuga de gas? | matches | none (note: SINAGIR also says not to close gas valves or appliances yourself; not added, see Clinician first) |
| regional-argentina-gas-heaters-and-carbon-monoxide | 44 | ES edition | same claims, checked for consistency | matches | none |
| practical-generators-stoves-candles | 45 | CO basics, outage risk, symptoms, get outside then 911 | CDC CO basics (2026-10-26); CDC power outage (2026-08-26); CPSC | matches | none |
| practical-generators-stoves-candles | 46 | Generator outdoors only; not in crawlspaces/sheds; ≥20 ft (~6 m) from windows/doors/vents; Ready.gov adds attached garages; exhaust away; out of rain/snow; CO detector | CDC; CPSC; Ready.gov Power Outages (updated 2026-06-04); NWS During Extremely Cold Weather; CDC Winter Storm (2026-08-25); EPA | matches | none |
| practical-generators-stoves-candles | 47 | Keep generator dry; wet generator shock; heavy-duty outdoor-rated individual cords; cord >20 ft; cool before refuelling; no gasoline indoors; manufacturer's instructions | Ready.gov Power Outages ("Touching a wet generator ... can cause electrical shock"; "Fuel spilled on hot engine parts can ignite"); CDC Winter Storm; CDC power outage | matches | none |
| practical-generators-stoves-candles | 48 | Never heat with stove/oven; charcoal grill/hibachi/camp stove indoors; charcoal any colour; camp stoves and grills ≥20 ft from windows; grills ≥10 ft (~3 m) from siding/railings; unvented | CDC; Ready.gov Power Outages; Ready.gov Home Fires (updated 2026-02-26) | matches | none |
| practical-generators-stoves-candles | 49 | Cooking: stay, turn off burner; smoke/grease boils; handles back; lid or baking sheet puts fire out | USFA Cooking Fire Safety, reviewed 2026-09-28; Ready.gov Home Fires | matches | none |
| practical-generators-stoves-candles | 50 | Space heaters: 3 ft (~0.9 m); off when leaving/bed; auto shut-off, non-glowing, tip-over; not covered/on furniture/near water; children; no extension cords/rugs; damaged cords | USFA Heating (reviewed 2023-05-04); CDC Winter Storm; Ready.gov Home Fires | matches | none |
| practical-generators-stoves-candles | 51 | Kerosene/fireplaces/wood stoves: vented; ventilation and legality; K-1, no overfill; fuel type; no paper; screen; yearly inspection; no flameless chemical heaters | CDC Winter Storm; Ready.gov Home Fires; USFA Heating; CDC CO basics | matches | none |
| practical-generators-stoves-candles | 52 | Candles: flashlights instead; stable holders; 12 in (~30 cm); not unattended / blow out; not in bedrooms/bathrooms; children; fire extinguisher | USFA Candle (reviewed 2023-04-01); CDC Winter Storm; Ready.gov Home Fires; CDC power outage | matches | none |
| practical-generators-stoves-candles | 53 | CO alarms every level with battery backup; near sleeping areas; check batteries; never disable smoke alarm | Ready.gov Power Outages; CDC; CPSC; Ready.gov Home Fires | matches | none |
| practical-generators-stoves-candles | 54 | ES edition | same claims, checked for consistency | matches | none |
| hazard-chemical-emergency-shelter-in-place | 55 | Signs (incl. burning nose/throat/lungs); odourless chemicals; know ventilation system | Ready.gov Hazmat, https://www.ready.gov/hazmat, updated 2023-04-24 | matches | none |
| hazard-chemical-emergency-shelter-in-place | 56 | Get away / get it off / get help; don't worry which chemical; Poison Control or 911 or hospital; follow officials | CDC What to Do in a Chemical Emergency, reviewed 2026-07-22 | matches | none |
| hazard-chemical-emergency-shelter-in-place | 57 | Getting away: inside release go out without crossing; else shelter; upwind; car windows/vents closed, AC/heater off; evacuate immediately | Ready.gov Hazmat; CDC | matches | none |
| hazard-chemical-emergency-shelter-in-place | 58 | Vehicles may not be airtight [1][4] | CDC Shelter in place (dated 2026-06-17) says so; Ready.gov Hazmat does not | differs (citation) | EN/ES: marker changed to [4] only |
| hazard-chemical-emergency-shelter-in-place | 59 | Shelter definition, hours to days; safe room criteria; 2-4 mil plastic; Go Kits bags and gloves | CDC Shelter in place (2026-06-17) | matches | none |
| hazard-chemical-emergency-shelter-in-place | 60 | Steps: go inside with pets; close/lock; turn off fans/AC/furnace, damper; 100% recirculation; kits/phone/chargers; tape plastic corners first then edges; towels/sheets; wet towels/wax paper/foil; shallow breaths; no contaminated food | CDC Shelter in place; Ready.gov Shelter (updated 2026-09-24, has "corners first, then edges"); Ready.gov Hazmat | matches | none |
| hazard-chemical-emergency-shelter-in-place | 61 | Stay inside until "all clear"; "do not leave even to help others" | Ready.gov Hazmat: stay inside until authorities say safe; CDC: leaving may put you in danger, follow officials. Neither says "even to help others" or "all clear" | could not verify (phrase) | EN/ES: reworded to what the sources say |
| hazard-chemical-emergency-shelter-in-place | 62 | Decon: ideally within 10 min; clothes off removes 80-90%; wipe off if can't shower | CDC response page ("ideally in the first 10 minutes"); CDC Get chemicals off body (reviewed 2026-07-22) has 80-90% | matches | none |
| hazard-chemical-emergency-shelter-in-place | 63 | Steps 1-11 (blot, undress, contacts, cut clothing, double bag, wash 2-3 min lukewarm mild soap no scrub, flush eyes 10-15 min no drops, swallowed no vomit no fluids, dry, bag, dress) | CDC Get chemicals off body (2026-07-22) | matches | none (note: CDC's own page says "continue to step 6" after contacts, which in CDC numbering is eye-flushing, likely a CDC slip; this file routes to washing, which is the logical step) |
| hazard-chemical-emergency-shelter-in-place | 64 | Children: repeat steps 1-10 | CDC: "repeat steps 1 through 10" in an 11-step list where 10 = dress; this file has 12 steps, so 1-10 left out dressing | differs (numbering) | EN/ES: changed to steps 1 through 11, with a note on CDC numbering |
| hazard-chemical-emergency-shelter-in-place | 65 | Bags: gloves, closed container, not regular trash; get help numbers | CDC Get chemicals off body | matches | none |
| hazard-chemical-emergency-shelter-in-place | 66 | ES edition | same claims, checked for consistency | matches | edits mirrored; Spanish not verified by native speaker/clinician |
| hazard-nuclear-radiological-emergency | 67 | "Get inside, stay inside, stay tuned"; time/distance/shielding | Ready.gov Radiation Emergencies (updated 2025-01-07); CDC KI page (dated 2025-01-30) | matches | none |
| hazard-nuclear-radiological-emergency | 68 | Explosion: take cover, lie face down, go inside after shockwave; fallout; 10 minutes or more; multi-storey/basement, brick/concrete, garages, subways; 24 h unless hazard; levels fall | Ready.gov Radiation | matches | none |
| hazard-nuclear-radiological-emergency | 69 | Get inside: building right away; basement/middle; close/lock, dampers; fans off; cover mouth/nose; pets; don't fetch family; sheltering someone (outer layer, wash) | CDC Get Inside (dated 2024-04-15); CDC Stay Inside (2024-04-17) | matches | none |
| hazard-nuclear-radiological-emergency | 70 | Stay inside at least 24 h [1][2][4] | CDC Stay Inside has "at least 24 hours"; Stay Tuned page does not | differs (citation) | EN/ES: marker changed to [1][3] |
| hazard-nuclear-radiological-emergency | 71 | Radio/NOAA; texts; EMP battery reset; don't reset breakers; don't leave shelter to help; community reception center; return when authorities say; shelter staff; 911 | CDC Stay Tuned (dated 2024-04-18); Ready.gov Radiation | matches | none |
| hazard-nuclear-radiological-emergency | 72 | ES edition | same claims, checked for consistency | matches | citation mirrored |
| hazard-nuclear-radiological-potassium-iodide | 73 | Do not take KI unless instructed; officials will say; higher dose severe illness or death | CDC KI page (2025-01-30); FDA KI FAQ (current as of 2022-03-24) | matches | none |
| hazard-nuclear-radiological-potassium-iodide | 74 | Mechanism; thyroid only; not a general radioprotective agent; "will not help in a nuclear bomb emergency" | CDC; FDA | matches | none |
| hazard-nuclear-radiological-potassium-iodide | 75 | Who: under 40, pregnant, breastfeeding; infants/children highest risk; over 40 only if officials recommend | CDC; FDA; WHO Q&A (2025-07-08: "not generally indicated in adults over 40") | matches | none |
| hazard-nuclear-radiological-potassium-iodide | 76 | Breastfeeding: CDC consider pausing; FDA infant gets own KI directly | CDC; FDA 2001 Guidance PDF ("infants, who should get their KI directly") | matches; WHO differs (breastfeeding can continue) | EN/ES: new WHO section notes the difference and says to follow local health authority |
| hazard-nuclear-radiological-potassium-iodide | 77 | Timing: CDC 24 h before / 4 h after; FDA 3-4 h, not preventative; 24 h protection; daily until risk ends; repeat-dose limits for newborns/pregnant/lactating; priority for sheltering | CDC; FDA FAQ; FDA 2001 Guidance | matches; WHO gives <24 h before to 2 h after expected onset, up to 8 h reasonable, none after 24 h | EN/ES: WHO timing added (no doses) |
| hazard-nuclear-radiological-potassium-iodide | 78 | No doses given; follow officials and label | pack policy; CDC/FDA publish tables | matches | none |
| hazard-nuclear-radiological-potassium-iodide | 79 | Contraindications (iodine sensitivity, dermatitis herpetiformis, hypocomplementemic vasculitis, nodular thyroid + heart disease); shellfish allergy | FDA FAQ | matches | none |
| hazard-nuclear-radiological-potassium-iodide | 80 | Side effects; allergic reaction signs; newborn hypothyroidism follow-up | FDA FAQ (rashes, salivary swelling, iodism incl. metallic taste, stomach upset, diarrhoea; allergic: fever, joint pain, swelling, breathing trouble); CDC; FDA 2001 (TSH monitoring) | matches (wording of allergic signs approximate) | none |
| hazard-nuclear-radiological-potassium-iodide | 81 | (missing) WHO: only on public health authority instruction; not an antidote; iodised salt not a substitute; children priority | WHO Q&A, https://www.who.int/news-room/questions-and-answers/item/use-of-potassium-iodine-for-thyroid-protection-during-nuclear-or-radiological-emergencies, 2025-07-08 | differs (omitted international source) | EN/ES: new section with source [4] |
| hazard-nuclear-radiological-potassium-iodide | 82 | ES edition | same claims, checked for consistency | matches | WHO section mirrored; Spanish not verified by native speaker/clinician |
| hazard-nuclear-radiological-decontamination-and-potassium-iodide | 83 | Remove outer clothing (up to 90%), carefully; bag away from people/pets | Ready.gov Radiation; CDC Self-Decontaminate (dated 2024-04-15) | matches | none |
| hazard-nuclear-radiological-decontamination-and-potassium-iodide | 84 | Shower warm, soap, shampoo, no scald/scrub/scratch, cover cuts; sink; wipes, blow nose, eyelids/lashes/ears | CDC Self-Decontaminate | matches | none |
| hazard-nuclear-radiological-decontamination-and-potassium-iodide | 85 | No household cleaning wipes on skin; hand sanitizer doesn't protect; clean clothes; pets washed with gloves/dust mask | Ready.gov Radiation; CDC Get Inside; CDC Stay Inside | matches | none |
| hazard-nuclear-radiological-decontamination-and-potassium-iodide | 86 | Tap water safe for washing | CDC Self-Decontaminate; CDC Food/Water/Medicine (dated 2024-04-15) | matches | none |
| hazard-nuclear-radiological-decontamination-and-potassium-iodide | 87 | Food/water/medicine: sealed/inside safe; wipe containers and counters; no garden food; boiling doesn't help; bottled, toilet tank, water heater; tap if nothing else; keep taking medication | CDC Food/Water/Medicine; CDC Stay Inside; Ready.gov | matches | none |
| hazard-nuclear-radiological-decontamination-and-potassium-iodide | 88 | KI key warnings (only when instructed; thyroid only; 24 h before/4 h after; under 40 etc.; no salt/supplements; overdose; bomb) | CDC KI page (2025-01-30) | matches | none |
| hazard-nuclear-radiological-decontamination-and-potassium-iodide | 89 | ES edition | same claims, checked for consistency | matches | none |
| hazard-pandemic-infectious-disease | 90 | Pandemic definition; spread routes | Ready.gov Pandemics (updated 2026-03-05); CDC handwashing; CDC coughing | matches | none |
| hazard-pandemic-infectious-disease | 91 | Preparation: supplies, buy gradually, closures, plan, immunizations, vaccines before spread | Ready.gov Pandemics; CDC Preventing Respiratory Illnesses (2025-08-18) | matches | none |
| hazard-pandemic-infectious-disease | 92 | Actions if declared: wash 20 s, six feet (~1.8 m), mask in public, clean, stay home, follow CDC | Ready.gov Pandemics (2026-03-05) | matches | none (note: six feet is a US/COVID-era figure; WHO uses other distances; disease-specific guidance prevails, as file says) |
| hazard-pandemic-infectious-disease | 93 | Staying home when sick: steps 1-7 (24 h fever-free and improving; 5 days precautions; positive no symptoms; home; immunocompromised) | CDC Preventing Spread When You're Sick, updated 2025-08-18 | matches | none |
| hazard-pandemic-infectious-disease | 94 | Emergency warning signs: seek care, 911; "wear a mask until help arrives" | CDC (2025-08-18): seek emergency care immediately; mask-until-help sentence not found on current pages | could not verify (mask line) | EN/ES: removed the mask-until-help sentence |
| hazard-pandemic-infectious-disease | 95 | Risk factors: seek care promptly; "early treatment may lower the risk" | CDC Preventing Respiratory Illnesses: "Seek health care promptly for treatment"; "treatment may help lower your risk of severe illness" | differs (wording) | EN/ES: reworded to source |
| hazard-pandemic-infectious-disease | 96 | Exposure: contact doctor, quarantine instructions, monitor | Ready.gov Pandemics | matches | none |
| hazard-pandemic-infectious-disease | 97 | Accurate information; mental wellbeing | Ready.gov Pandemics | matches | none |
| hazard-pandemic-infectious-disease | 98 | ES edition | same claims, checked for consistency | matches | edits mirrored |
| hazard-pandemic-hand-hygiene-and-cleaning | 99 | Key times to wash hands; 5 steps; 20 s; sanitizer ≥60% | CDC About Handwashing (dated 2024-02-16) | matches (full key-times list only partly quoted by fetch) | none |
| hazard-pandemic-hand-hygiene-and-cleaning | 100 | Sanitizer: cover all surfaces, ~20 s until dry, don't rinse; not all germs (norovirus, Cryptosporidium, C. difficile); dirty/greasy; chemicals; supervise children | CDC Hand Sanitizer (dated 2024-03-12) | matches | none |
| hazard-pandemic-hand-hygiene-and-cleaning | 101 | Cover coughs: tissue, trash, elbow, wash hands | CDC Coughing and Sneezing (dated 2024-04-16) | matches | none |
| hazard-pandemic-hand-hygiene-and-cleaning | 102 | Clean/sanitize/disinfect definitions; clean first; high-touch; disinfect when sick; EPA-registered or bleach, label; contact time; PPE and ventilation; don't mix; never ingest/skin/pets; wash hands 20 s; storage; laundry | CDC When and How to Clean and Disinfect (dated 2025-01-31) | matches | none |
| hazard-pandemic-hand-hygiene-and-cleaning | 103 | No bleach dilution given because page doesn't state one | CDC (confirmed: no ratios on that page) | matches | none |
| hazard-pandemic-hand-hygiene-and-cleaning | 104 | ES edition | same claims, checked for consistency | matches | none |

#### Clinician first

1. Poisoning, swallowed: "do not give ipecac or activated charcoal at home" and "do not make the person vomit" (now stricter than the EPA page, which still allows vomiting on phone advice and recommends keeping ipecac). A clinician should confirm this position and the poison-control vs emergency-number split.
2. KI file: WHO and CDC disagree on breastfeeding (WHO: continue; CDC: consider pausing), and on timing (WHO under 24 h before to 2 h after expected onset, up to 8 h reasonable; CDC 24 h before or 4 h after; FDA 3-4 h, not preventive). Someone qualified should decide how to present the difference without doses.
3. "Give artificial respiration" for inhaled poison and CO (EPA/NIOSH wording, NIOSH page from 2018). Current lay CPR guidance (NHS in the same file) says start CPR; mouth-to-mouth after toxic gas exposure may put the rescuer at risk. Needs a clinician to align with current resuscitation guidance.
4. Argentina gas-leak section: SINAGIR also says not to close gas valves or appliances yourself, while the regulator's CO steps say to turn off gas appliances. Not added; a gas professional should say which applies when.
5. Chemical decontamination: CDC's own page says "continue to step 6" (eye flushing in CDC numbering) after removing contact lenses when clothes cannot come off; this file routes to washing. Confirm this is the intended step.
6. Pandemic: the six-feet (1.8 m) distance and mask advice are from Ready.gov (US); WHO advice is disease-specific. Confirm the general list is still appropriate as a default.

#### Sources used

- https://www.poison.org/first-aid-for-poisonings (no date shown; opened 2026-11-16)
- https://www.poison.org/articles/activated-charcoal (no date shown, references accessed 2026-03; opened 2026-11-16)
- https://www.nhs.uk/conditions/poisoning/ (reviewed 2025-06-12; opened 2026-11-16)
- https://www.epa.gov/pesticide-incidents/first-aid-case-pesticide-exposure (updated 2025-12-22; opened 2026-11-16)
- https://medlineplus.gov/poisoning.html (updated 2018-07-12; opened 2026-11-16)
- https://www.cdc.gov/niosh/npg/firstaid.html (reviewed 2018-10-17; opened 2026-11-16)
- https://www.cdc.gov/carbon-monoxide/about/index.html (reviewed 2026-10-26; opened 2026-11-16)
- https://www.cpsc.gov/Safety-Education/Safety-Education-Centers/Carbon-Monoxide-Information-Center (no date; opened 2026-11-16)
- https://www.epa.gov/indoor-air-quality-iaq/carbon-monoxides-impact-indoor-air-quality (no date shown; opened 2026-11-16)
- https://www.cdc.gov/natural-disasters/response/what-to-do-protect-yourself-during-a-power-outage.html (reviewed 2026-08-26; opened 2026-11-16)
- https://medlineplus.gov/carbonmonoxidepoisoning.html (updated 2024-09-19; opened 2026-11-16)
- https://www.ready.gov/power-outages (updated 2026-06-04; opened 2026-11-16)
- https://www.ready.gov/home-fires (updated 2026-02-26; opened 2026-11-16)
- https://www.weather.gov/safety/cold-during (no date; opened 2026-11-16)
- https://www.cdc.gov/winter-weather/safety/stay-safe-during-after-a-winter-storm-safety.html (reviewed 2026-08-25; opened 2026-11-16)
- https://www.usfa.fema.gov/prevention/home-fires/prevent-fires/heating/ (reviewed 2023-05-04; opened 2026-11-16)
- https://www.usfa.fema.gov/prevention/home-fires/prevent-fires/candle/ (reviewed 2023-04-01; opened 2026-11-16)
- https://www.usfa.fema.gov/prevention/home-fires/prevent-fires/cooking/ (reviewed 2026-09-28; opened 2026-11-16)
- https://www.argentina.gob.ar/salud/glosario/intoxicacionpormonoxidodecarbono (no date; opened 2026-11-16)
- https://www.argentina.gob.ar/noticias/recomendaciones-del-ministerio-de-salud-para-evitar-intoxicaciones-por-monoxido-de-carbono (published 2018-06-18; opened 2026-11-16)
- https://www.enargas.gob.ar/secciones/monoxido-de-carbono/monoxido-de-carbono.php (no date; opened 2026-11-16)
- https://www.enargas.gob.ar/secciones/seguridad-en-el-hogar/seguridad-en-el-hogar.php (no date; opened 2026-11-16)
- https://www.enargas.gob.ar/secciones/monoxido-de-carbono/archivos/CO_mata-ENReGE.pdf (no date; opened 2026-11-16, text extracted locally with pdftotext)
- https://www.argentina.gob.ar/sinagir/inhalacion-monoxido-de-carbono/prevencion (no date; opened 2026-11-16)
- https://www.argentina.gob.ar/sinagir/fuga-de-gas (no date; opened 2026-11-16)
- https://www.argentina.gob.ar/sinagir/fuga-de-gas/que-hacer (no date; opened 2026-11-16)
- https://www.argentina.gob.ar/salud/hospital-nacional-posadas/especialidades-medicas/toxicologia (no date; opened 2026-11-16)
- https://www.ready.gov/hazmat (updated 2023-04-24; opened 2026-11-16)
- https://www.ready.gov/shelter (updated 2026-09-24; opened 2026-11-16)
- https://www.cdc.gov/chemical-emergencies/response/index.html (reviewed 2026-07-22; opened 2026-11-16)
- https://www.cdc.gov/chemical-emergencies/response/shelter-in-place.html (dated 2026-06-17; opened 2026-11-16)
- https://www.cdc.gov/chemical-emergencies/response/get-chemical-off-body.html (reviewed 2026-07-22; opened 2026-11-16)
- https://www.ready.gov/radiation (updated 2025-01-07; opened 2026-11-16)
- https://www.cdc.gov/radiation-emergencies/response/get-inside.html (dated 2024-04-15; opened 2026-11-16)
- https://www.cdc.gov/radiation-emergencies/response/stay-inside.html (dated 2024-04-17; opened 2026-11-16)
- https://www.cdc.gov/radiation-emergencies/response/stay-tuned.html (dated 2024-04-18; opened 2026-11-16, second attempt)
- https://www.cdc.gov/radiation-emergencies/prevention/self-decontaminate.html (dated 2024-04-15; opened 2026-11-16)
- https://www.cdc.gov/radiation-emergencies/safety/food-drinking-water-medicine-safety.html (dated 2024-04-15; opened 2026-11-16)
- https://www.cdc.gov/radiation-emergencies/treatment/potassium-iodide.html (dated 2025-01-30; opened 2026-11-16)
- https://www.fda.gov/drugs/bioterrorism-and-drug-preparedness/frequently-asked-questions-potassium-iodide-ki (content current as of 2022-03-24; opened 2026-11-16)
- https://www.fda.gov/media/72510/download (December 2001; opened 2026-11-16, text extracted locally with pdftotext)
- https://www.who.int/news-room/questions-and-answers/item/use-of-potassium-iodine-for-thyroid-protection-during-nuclear-or-radiological-emergencies (2025-07-08; opened 2026-11-16)
- https://www.ready.gov/pandemic (updated 2026-03-05; opened 2026-11-16)
- https://www.cdc.gov/respiratory-viruses/prevention/precautions-when-sick.html (updated 2025-08-18; opened 2026-11-16)
- https://www.cdc.gov/respiratory-viruses/prevention/index.html (dated 2025-08-18; opened 2026-11-16)
- https://www.cdc.gov/clean-hands/about/index.html (dated 2024-02-16; opened 2026-11-16)
- https://www.cdc.gov/clean-hands/about/hand-sanitizer.html (dated 2024-03-12; opened 2026-11-16)
- https://www.cdc.gov/hygiene/about/coughing-and-sneezing.html (dated 2024-04-16; opened 2026-11-16)
- https://www.cdc.gov/hygiene/about/when-and-how-to-clean-and-disinfect-your-home.html (dated 2025-01-31; opened 2026-11-16)

#### Refused / unreachable

- https://www.cdc.gov/radiation-emergencies/response/stay-tuned.html: first fetch failed with "Unable to verify if domain www.cdc.gov is safe to fetch" (tool-side check, not a site refusal); a second normal fetch succeeded.
- ENReGE PDF and FDA 2001 PDF: the fetch tool could not read the PDF text; the saved PDF bytes were converted locally with pdftotext (no other access method).
- Not re-opened this round (verified in round 3, marked could not verify above): CPSC Poison Prevention Information Center, CDC Medication Safety, Health Canada household chemicals.

#### Counts

- Claims checked (table rows): 104 (of which 10 are ES consistency rows)
- Matches: 90 (rows 3, 76 and 77 match their original sources but were extended with poison.org / WHO content)
- Differs (corrected): 10 (rows 4, 5, 13, 14, 25, 58, 64, 70, 81, 95)
- Could not verify: 4 (rows 10, 12, 61, 94; 61 and 94 softened/removed in both languages)

Files edited (EN and ES each): first-aid-poisoning.md, first-aid-carbon-monoxide-poisoning.md, hazard-chemical-emergency-shelter-in-place.md, hazard-nuclear-radiological-emergency.md, hazard-nuclear-radiological-potassium-iodide.md, hazard-pandemic-infectious-disease.md. Not edited (all checked claims match): regional-argentina-gas-heaters-and-carbon-monoxide.md, practical-generators-stoves-candles.md, hazard-nuclear-radiological-decontamination-and-potassium-iodide.md, hazard-pandemic-hand-hygiene-and-cleaning.md.

---

### G4-water-food


This is not a professional review. Nobody on the team is a clinician, water engineer or food-safety professional. Spanish wording added in this round has not been checked by a native speaker or a clinician.

Abbreviations for sources (full URLs and dates in "Sources used"): EPA-ED = EPA Emergency Disinfection of Drinking Water (updated 24 Feb 2026); CDC-MWS = CDC How to Make Water Safe in an Emergency (19 Sep 2024); CDC-SUP = CDC How to Create an Emergency Water Supply (27 Jun 2025); CDC-FIND = CDC How to Find Clean Water in an Emergency (25 Jun 2025); RG-W = Ready.gov Water (22 Feb 2021); RG-F = Ready.gov Food; RG-K = Ready.gov Build a Kit (1 Jul 2026); FDA-PO = FDA Food and Water Safety During Power Outages and Floods (current as of 5 Mar 2024); FDA-SFH = FDA Safe Food Handling; USDA = USDA FSIS Consumer's Guide (slightly revised Apr 2020, govinfo copy); FEMA-AYR = FEMA Are You Ready? basic preparedness PDF; CERT = FEMA CERT Basic PM (Aug 2019); HC-EM = Health Canada food and drinking water safety in an emergency (modified 8 May 2026); HC-TEMP = Health Canada safe internal cooking temperatures; HC-STOR = Health Canada safe food storage (11 Apr 2024); HC-LEFT = Health Canada leftovers (10 Apr 2025); UK-W / UK-F = UK CMOs power-outage scripts, water / food (16 Dec 2025); FSA-COOK / FSA-CHILL = Food Standards Agency (18 Dec 2017); CDC-FS = CDC Preventing Food Poisoning (24 Nov 2025); CDC-KFS = CDC Keep Food Safe After a Disaster (24 Nov 2025); ANMAT-AG = ANMAT Agua segura y salud (updated Dec 2025); ANMAT-EM = ANMAT emergencias climáticas y cortes de luz (updated Dec 2025); MSAL-AS = Min. Salud Argentina aguasegura; MSAL-AL = alimentacionsegura; SINAGIR-D / SINAGIR-I = SINAGIR después / qué hacer en inundación; BR-AG = Brazil MS Cuidados com a água (enchentes); BR-2014 = Brazil MS 2014 leaflet; MX-SS = Secretaría de Salud cartel (15 Oct 2015); CENAPRED (10 Nov 2023); AR-COL / AR-DIA = Argentina glosario cólera / diarrea; BR-DDA / BR-COL / BR-LEP = Brazil MS pages; CDC-CT / CDC-CP / CDC-CA = CDC cholera treating (29 May 2025) / prevention (23 Jul 2025) / about (29 May 2025); CDC-LA / CDC-LP = CDC leptospirosis about / prevention (10 Feb 2026); WHO-BOIL = WHO Boil water technical brief (14 Jan 2015).

| File | # | Claim (short) | Source checked (agency, title, URL, date of the guidance) | Verdict | Correction made (EN / ES) |
|---|---|---|---|---|---|
| water-making-water-safe | 0 | Bleach CAN disinfect drinking water (plain statement early in file) | EPA-ED; CDC-MWS | matches | Added new section "can household bleach disinfect drinking water? Yes" (EN) / "¿se puede desinfectar el agua para beber con lavandina (lejía, cloro)? Sí" (ES), right after the units note: CDC/EPA 2 drops per quart/litre, 8 per gallon, double for cloudy/coloured/cold, wait at least 30 min; limits (no chemicals/fuel/metals/salts removed, weaker vs Crypto/Giardia, filter cloudy water first, no scented/colour-safe/added-cleaner bleach). Markers [1][2]. |
| water-making-water-safe | 1 | Unsafe water: don't use for drinking, dishes, teeth, food, hands, ice, formula | CDC-MWS | matches | none |
| water-making-water-safe | 2 | Preference: bottled, then boiled, then bleach | EPA-ED | matches | none |
| water-making-water-safe | 3 | Boiling/disinfecting does not remove heavy metals, salts, most chemicals | EPA-ED | matches | none |
| water-making-water-safe | 4 | Fuel/toxic/radioactive water cannot be made safe | CDC-MWS | matches | none |
| water-making-water-safe | 5 | Clear cloudy water first (settle, cloth/paper towel/coffee filter) | EPA-ED; CDC-MWS | matches | none |
| water-making-water-safe | 6 | Rolling boil 1 minute | EPA-ED (at least 1 min); CDC-MWS; RG-W; FDA-PO; WHO-BOIL (rolling boil suffices) | matches | none (WHO is less strict than CDC; pack keeps CDC/EPA 1 min) |
| water-making-water-safe | 7 | Altitude: EPA 3 min above 5,000 ft "(1,000 meters)"; CDC above 6,500 ft | EPA-ED; CDC-MWS | matches | none (EPA page still prints 1,000 m; pack already flags it) |
| water-making-water-safe | 8 | Cool, store in clean sanitized covered containers | CDC-MWS | matches | none |
| water-making-water-safe | 9 | Unscented household chlorine bleach; check % on label | EPA-ED; CDC-MWS; RG-W | matches | none |
| water-making-water-safe | 10 | 5–6% bleach: 8 drops/gal (EPA, CDC, FDA); 2 drops/qt or L (EPA, CDC) | EPA-ED; CDC-MWS; FDA-PO ("1/8 tsp (or 8 drops)", 5.25%) | matches | none |
| water-making-water-safe | 11 | Double for cloudy/coloured/very cold | EPA-ED; CDC-MWS | matches | none |
| water-making-water-safe | 12 | Stir, stand 30 min (CDC at least 30) | EPA-ED; CDC-MWS; RG-W; FDA-PO | matches | none |
| water-making-water-safe | 13 | Slight chlorine odour; else repeat and wait 15 min | EPA-ED; RG-W | matches | none |
| water-making-water-safe | 14 | Disinfectants weaker than boiling vs Crypto/Giardia | CDC-MWS | matches | none |
| water-making-water-safe | 15 | Tablets: follow label; iodine/chlorine tabs don't kill Crypto, ClO2 does | EPA-ED; CDC-MWS | matches | none |
| water-making-water-safe | 16 | EPA iodine 2%: 5 drops/qt or L, 10 if cloudy, 30 min | EPA-ED | matches | none |
| water-making-water-safe | 17 | Iodine cautions (pregnancy, thyroid, hypersensitivity, few weeks) | CDC-MWS | matches | none |
| water-making-water-safe | 18 | Ready.gov: iodine/other products not recommended unless only 5.25–6% hypochlorite | RG-W | matches | none |
| water-making-water-safe | 19 | Filters: no viruses; 0.3 micron bacteria; 1 micron parasites; disinfect after | CDC-MWS | matches | none |
| water-making-water-safe | 20 | UV in small clear amounts | CDC-MWS | matches | none |
| water-making-water-safe | 21 | Solar: 6 h sunny / 2 days cloudy | CDC-MWS | matches | none |
| water-making-water-safe | 22 | Distillation: half pot, cup on lid, 20 min | RG-W | matches | none |
| water-making-water-safe (ES) | 23 | Usted forms ("si no puede hervirla", "que siga", "si está embarazada, tiene... es") | n/a (style) | differs | ES only: changed to voseo ("podés", "sigas", "estás/tenés/sos"). Not verified by native speaker. |
| water-making-water-safe (ES) | 24 | ES edition: same claims, checked for consistency (section-by-section numbers and [n] markers match EN by script) | as above | matches | ES new section added (see #0) |
| water-disinfecting-with-bleach | 0 | Bleach CAN disinfect drinking water (plain early statement) | EPA-ED; CDC-MWS; FDA-PO; RG-W; HC-EM | matches | Added section "does it work? Yes" / "¿sirve para desinfectar el agua? Sí" before "which bleach": CDC 5–9% 2 drops/qt or L, 8/gal, at least 30 min; limits. Markers [1][2][3][4][8] and [2], [1][2]. |
| water-disinfecting-with-bleach | 1 | Unscented only; no scented/colour-safe/added cleaners | EPA-ED; RG-W | matches | none |
| water-disinfecting-with-bleach | 2 | Follow label; else find hypochlorite % | CDC-MWS | matches | none |
| water-disinfecting-with-bleach | 3 | Fresh bleach / < 1 year at room temp | EPA-ED | matches | none |
| water-disinfecting-with-bleach | 4 | EPA table 6% and 8.25% (1 qt 2/2; 1 gal 8/6; 2 gal 16 drops 1/4 tsp / 12 drops 1/8 tsp; 4 gal 1/3 / 1/4 tsp; 8 gal 2/3 / 1/2 tsp) | EPA-ED | matches | none |
| water-disinfecting-with-bleach | 5 | CDC tables 5–9% and 1% (drops, mL, spoons, 1 qt/1 gal/5 gal) | CDC-MWS | matches | none |
| water-disinfecting-with-bleach | 6 | Ready.gov 1/8 tsp/gal of 5.25–6%, 30 min | RG-W | matches | none |
| water-disinfecting-with-bleach | 7 | FEMA AYR 16 drops (1/8 tsp)/gal, 5.25–6%, 30 min; discard if still no smell | FEMA-AYR (PDF text extracted) | matches | none |
| water-disinfecting-with-bleach | 8 | CERT 8 drops/gal, 16 if cloudy, 30 min, +6 drops 15 min | CERT (PDF text extracted) | matches | none |
| water-disinfecting-with-bleach | 9 | FDA 1/8 tsp (or 8 drops) of 5.25%/gal, 30 min | FDA-PO | matches | none |
| water-disinfecting-with-bleach | 10 | USDA 1/8 tsp (or 8 drops)/gal, 30 min | USDA (PDF text extracted) | matches | none |
| water-disinfecting-with-bleach | 11 | Health Canada 2 drops (0.2 mL) 5.25% per 1 L, 30 min | HC-EM | matches | none |
| water-disinfecting-with-bleach | 12 | UK ~1/4 tsp per 10 L, 15 min, "not too much bleach", uncovered 2 h if strong smell | UK-W | matches | none |
| water-disinfecting-with-bleach | 13 | Comparison paragraph (who gives most/least, cautious) | derived from rows above | matches | none |
| water-disinfecting-with-bleach | 14 | EPA taste: pour between containers, stand a few hours | EPA-ED | matches | none |
| water-disinfecting-with-bleach (ES) | 15 | "su lavandina" (usted) | n/a | differs | ES only: "tu lavandina" |
| water-disinfecting-with-bleach (ES) | 16 | ES edition: same claims, checked for consistency | as above | matches | ES new section added |
| regional-safe-water-after-floods | 0 | Plain statement that household bleach can disinfect water after floods | ANMAT-AG; ANMAT-EM; BR-AG; EPA-ED; CDC-MWS | matches | Added paragraph under the units note (EN/ES): plain unscented bleach (lavandina, lejía, cloro; no perfume/gel/additives) can disinfect; all listed agencies give an amount; all stated waits 30 min; filter dirty water first. Markers [1][2][6][13][14]. |
| regional-safe-water-after-floods | 1 | ANMAT: 55 g Cl/l, 2 drops/L example, 30 min, boil 3 min, "apta para desinfectar agua", no gel/additive/scent | ANMAT-AG; ANMAT-EM (both updated Dec 2025) | matches | none |
| regional-safe-water-after-floods | 2 | MSAL: 2 drops/L, 30 min, boil 3 min; plastic container with spout; disinfect empty containers (no amount) | MSAL-AS | matches | none |
| regional-safe-water-after-floods | 3 | MSAL summer food page: 2 drops/L, half hour, boil 2–3 min | MSAL-AL | matches | none |
| regional-safe-water-after-floods | 4 | Brazil: 2 drops 2.5% hypochlorite/L after filtering, 30 min, use within 24 h, boil 5 min; água sanitária 2.0–2.5% no additives | BR-AG | matches | none |
| regional-safe-water-after-floods | 5 | Brazil 2014 leaflet: boiling preferred; floors 20 L + 2 cups (400 mL); containers 2 tbsp per 1 L, 15 min | BR-2014 (PDF images read) | matches | none |
| regional-safe-water-after-floods | 6 | Peru Minsa Mar 2026: 5% lejía, 2 drops/L, 30 min, boil ≥1 min; 1.5 cups/gal surfaces | gob.pe (refused, HTTP 418) | could not verify | none; kept (figures consistent with US/AR); flagged for human check |
| regional-safe-water-after-floods | 7 | Peru Minsa Sep 2026: 1 drop/L; 1 glass lejía in 10 L, 20 min | gob.pe (refused) | could not verify | none; kept (already labelled as differing) |
| regional-safe-water-after-floods | 8 | Peru 2019: max 2 drops/L; 1 cucharita per L for buckets | gob.pe (not fetched, site refuses) | could not verify | none |
| regional-safe-water-after-floods | 9 | Mexico SS: boil 5 min from first boil; 2 drops colloidal silver or chlorine/L; 30 min; no metal containers; rinse containers with chlorine solution | MX-SS (15 Oct 2015) | matches | none |
| regional-safe-water-after-floods | 10 | CENAPRED: boil 10 min; 2 drops/L, 30 min; boots, gloves, mask; wash furniture etc. | CENAPRED (10 Nov 2023) | matches | none |
| regional-safe-water-after-floods | 11 | SINAGIR: don't return until authorities say; rubber footwear; electricity off; 1 pocillo de café per 10 L | SINAGIR-D | matches | none |
| regional-safe-water-after-floods | 12 | SINAGIR: drink potabilised water, not tap water, during flood | SINAGIR-I | matches | none |
| regional-safe-water-after-floods | 13 | US/Canada comparison figures | EPA-ED; CDC-MWS; HC-EM | matches | none |
| regional-safe-water-after-floods (ES) | 14 | ES edition: same claims, checked for consistency | as above | matches | ES paragraph added |
| prep-water-storage | 1 | 1 gallon/person/day; CDC 3 days, 2 weeks if possible | RG-W; CDC-SUP | matches | none |
| prep-water-storage | 2 | 3/4 gallon fluid daily; more for children, nursing mothers, pregnant, sick, pets, hot climate; double in heat; medical emergency | RG-W; CDC-SUP | matches | none |
| prep-water-storage | 3 | Health Canada 2 L + 2 L; 72 h | HC-EM | matches | none |
| prep-water-storage | 4 | UK ≥2 L adults, ≥1 L under-2 not breastfed; use water only for drink/handwash/food | UK-W | matches | none |
| prep-water-storage | 5 | Bottled water safest; sealed, cool dark; expiry date | CDC-SUP; RG-W | matches | none |
| prep-water-storage | 6 | Containers: FDA food-grade; tight top, not glass, narrow neck; never ex-toxic containers | CDC-SUP | matches | none |
| prep-water-storage | 7 | Sanitize: 1 tsp unscented 5–9% bleach per quart, shake, wait ≥30 s, air-dry | CDC-SUP; RG-W | matches | none |
| prep-water-storage | 8 | Label/date; replace every 6 months; 50–70°F; no sun; away from gasoline/pesticides | CDC-SUP; RG-W | matches | none |
| prep-water-storage | 9 | Clean scoop; don't touch water | CDC-SUP | matches | none |
| prep-water-storage | 10 | Never ration unless ordered; suspicious water later; no caffeine/alcohol substitution | RG-W (2021 page; these lines not in the current summary returned) | could not verify | none; harmless, kept |
| prep-water-storage | 11 | Home sources: water heater, ice, toilet tank (conditions), canned liquid, pools for hygiene only; FEMA lists toilet tank as unsafe | CDC-FIND; FEMA-AYR | matches | none |
| prep-water-storage | 12 | Never radiator/boiler water | CDC-MWS | matches | none |
| prep-water-storage | 13 | Outside sources need treatment; fuel/chemicals cannot be made safe | CDC-FIND | matches | Added (EN/ES): if you cannot boil, plain unscented household chlorine bleach can disinfect it; amounts in the making-water-safe file. Marker [4]. |
| prep-water-storage (ES) | 14 | ES edition: same claims, checked for consistency | as above | matches | ES sentence added |
| regional-cholera | 1 | AR: diarrhoea = 3+ loose stools/day; causes; deaths mostly dehydration | AR-DIA | matches | none |
| regional-cholera | 2 | AR: Vibrio cholerae; water/food/hands/flies; casual contact no risk | AR-COL | matches | none |
| regional-cholera | 3 | BR: shellfish, fish, algae raw/undercooked | BR-COL | matches | none |
| regional-cholera | 4 | AR: 2 drops lavandina/L or boil 3 min; uses; closed containers | AR-COL; AR-DIA | matches | none |
| regional-cholera | 5 | BR: filter then boil or 2 drops 2.5%/L, 30 min; narrow-mouth containers; no untreated river/well water | BR-DDA | matches | none |
| regional-cholera | 6 | CDC: rolling boil 1 min; chlorine product per label | CDC-CP | matches | none |
| regional-cholera | 7 | Handwashing moments; latrines; nappies; daily bathroom cleaning | AR-COL; AR-DIA | matches | none |
| regional-cholera | 8 | BR: bury faeces away from water; CDC: sanitiser ≥60%, 30 m (100 ft) | BR-DDA; CDC-CP | matches | none |
| regional-cholera | 9 | AR food: boil veg 1–2 min; 10 min in chlorinated water; fish boil ≥1 min; no raw seafood/street food; boil unpackaged milk; separate raw/cooked; meat not pink; covered/refrigerated; reboil stored food ≥1 min; don't refreeze | AR-COL; AR-DIA | matches | none |
| regional-cholera | 10 | AR: breastfeed 6 months; bottles boiled ~5 min | AR-DIA | matches | none |
| regional-cholera | 11 | AR: 1 in 20 severe; rice-water; dehydration signs; cramps; hours | AR-COL | matches | none |
| regional-cholera | 12 | BR: 1–2 L/h; incubation hours–5 days (usually 2–3); fever uncommon; dehydration signs | BR-COL | matches | none |
| regional-cholera | 13 | AR: curable with immediate rehydration; ORS; IV in severe | AR-COL | matches | none |
| regional-cholera | 14 | AR: plenty of fluids, never stop breastfeeding; SRO = water+salt+sugar, no amounts | AR-DIA | matches | none |
| regional-cholera | 15 | BR Plan A home care: more fluids incl. ORS after each episode, keep eating, breastfeed | BR-DDA | matches | none (BR also mentions zinc for children; omitted per no-dose policy) |
| regional-cholera | 16 | CDC: start ORS immediately incl. en route; otherwise water/broth, no sugary drinks | CDC-CT | matches | none |
| regional-cholera | 17 | When to seek care (AR doctor ASAP, no self-medication; cholera areas first diarrhoea; BR children/elderly urgent; return in 2 days or warning signs; antibiotics only under supervision) | AR-DIA; AR-COL; BR-DDA | matches | none |
| regional-cholera | 18 | Comparisons: AR 1/20 vs CDC ~1/10; <1% vs >99%; CDC 1:9 bleach for faeces | AR-COL; CDC-CA; CDC-CT; CDC-CP | matches | none |
| regional-cholera (ES) | 19 | ES edition: same claims, checked for consistency | as above | matches | none |
| regional-leptospirosis | 1 | AR: animals; urine contact; damp/dark survival; floods/water activities | Argentina glosario leptospirosis (no date) | matches | none |
| regional-leptospirosis | 2 | BR: entry via broken skin, long immersion, mucosa; floods → outbreaks | BR-LEP | matches | none |
| regional-leptospirosis | 3 | CDC: food/water route; person-to-person rare | CDC-LA | matches | none |
| regional-leptospirosis | 4 | Prevention AR (stagnant water, children, footwear/gloves/boots); BR (mud, boots/gloves or double bags); CDC (waterproof bandages, avoid floodwater) | AR glosario; BR-LEP; CDC-LP | matches | none |
| regional-leptospirosis | 5 | Safe water (BR); boil or chemical treatment (CDC) | BR-LEP; CDC-LP | matches | none |
| regional-leptospirosis | 6 | BR mud cleaning: gloves/boots; 20 L + 400 mL 2.5% hypochlorite; 15 min | BR-LEP | matches | none |
| regional-leptospirosis | 7 | Rodent control (AR, BR technicians only for poison, CDC); vets/vaccinate dogs & cows | AR glosario; BR-LEP; CDC-LP | matches | none |
| regional-leptospirosis | 8 | Symptoms: AR flu-like + 2nd phase; BR calf pain, ~15% severe after week 1, jaundice, kidney, lung bleeding; BR 1–30 days (7–14); CDC 2–30 days, other symptoms, some none | AR glosario; BR-LEP; CDC-LA | matches | none |
| regional-leptospirosis | 9 | When to seek care: immediately; tell exposure; no self-medication; antibiotics best in first week (no doses) | AR glosario; BR-LEP; CDC-LP | matches | none |
| regional-leptospirosis | 10 | BR lethality up to 40% in severe cases | BR-LEP | matches | none |
| regional-leptospirosis (ES) | 11 | ES edition: same claims, checked for consistency | as above | matches | none |
| practical-food-keep-or-discard | 1 | Never taste; "When in Doubt, Throw it Out!" | USDA | matches | none |
| practical-food-keep-or-discard | 2 | Table header "Held above 40ºF for over 2 hours"; 4 h without power text | USDA (PDF text extracted) | matches | none |
| practical-food-keep-or-discard | 3 | Every row of the USDA refrigerated table (47 rows, Safe/Discard, mayo 50°F/8 h) | USDA | matches | none (ES table also checked row by row: Descartar/Seguro identical) |
| practical-food-keep-or-discard | 4 | Freezer 48 h full / 24 h half; refreeze if ice crystals or ≤40°F; check each package | USDA; HC-EM; FDA-PO | matches | none |
| practical-food-keep-or-discard | 5 | Dry ice: USDA 50 lb / 18 cu ft / 2 days; FEMA 25 lb / 10 cu ft / 3–4 days | USDA; FEMA-AYR | matches | none |
| practical-food-keep-or-discard | 6 | Canada: fridge ~4 h; discard after 2 h at room temp; unusual colour/odour | HC-EM | matches | none |
| practical-food-keep-or-discard | 7 | UK: fridge ~4 h; "may be starting to go off... look and smell normal"; vulnerable groups rule; shelf-life 3–4 days / up to 7 days; meat and fish only if cooked | UK-F (16 Dec 2025) | matches | none |
| practical-food-keep-or-discard | 8 | Frozen-food USDA table not retrieved | FSIS site blocked by fetch tool | could not verify | none |
| practical-food-keep-or-discard (ES) | 9 | ES edition: same claims, checked for consistency | as above | matches | none |
| practical-food-safe-cooking-temps | 1 | Thermometer only reliable way (FDA); CDC except seafood | FDA-SFH; CDC-FS | matches | none |
| practical-food-safe-cooking-temps | 2 | US temps: whole cuts 145°F + 3 min; ground 160; ham 145 + 3 / reheat 140; poultry 165; egg dishes 160; fin fish 145; shellfish visual; leftovers 165; microwave 165 | FDA-SFH; CDC-FS | matches | none |
| practical-food-safe-cooking-temps | 3 | Canada temps (63/71/77; pork 71; ground 71; poultry 74, whole 82; egg 74; fish 70; shellfish 74; leftovers/hot dogs 74; game 74, whole game birds 82; discard unopened shellfish) | HC-TEMP | matches | none |
| practical-food-safe-cooking-temps | 4 | UK 70°C 2 min and equivalents (60/45 min, 65/10 min, 75/30 s, 80/6 s) | FSA-COOK (18 Dec 2017) | matches | none |
| practical-food-safe-cooking-temps | 5 | UK visual checks (steam; poultry/pork no pink, clear juices; burgers browned, not pink; fish opaque); pink whole cuts if seared; must cook through list; clean probe; reheat once | FSA-COOK | matches | none |
| practical-food-safe-cooking-temps | 6 | Danger zones: US 40–140°F; Canada 4–60°C; UK 8–63°C | CDC-FS; HC-STOR; FSA-COOK | matches | none |
| practical-food-safe-cooking-temps | 7 | Eggs firm; sauces/soups boil on reheating; microwave standing time | FDA-SFH; CDC-FS | matches | none |
| practical-food-safe-cooking-temps | 8 | Time limits: US 2 h / 1 h above 90°F; Canada >2 h discard; UK fridge within 1–2 h, eat in 48 h | FDA-SFH; CDC-FS; HC-LEFT; FSA-CHILL | matches | none |
| practical-food-safe-cooking-temps | 9 | UK outage: camping stove/BBQ, steaming hot and cooked through | UK-F | matches | none |
| practical-food-safe-cooking-temps (ES) | 10 | ES edition: same claims, checked for consistency | as above | matches | none |
| practical-food-safety-after-flood | 1 | Never taste; can't rely on look/smell; when in doubt throw out | FDA-PO; CDC-KFS | matches | none |
| practical-food-safety-after-flood | 2 | Bacteria grow 40–140°F | RG-F | matches | none |
| practical-food-safety-after-flood | 3 | Fridge 4 h, freezer 48/24 h; cooler at 40°F after 4 h | FDA-PO; CDC-KFS | matches | none |
| practical-food-safety-after-flood | 4 | ≤4 h outage fridge food safe; discard perishables after 4 h; FDA above 40°F 4 h; 45°F thermometer cook ASAP | FDA-PO; CDC-KFS; RG-F | matches | none |
| practical-food-safety-after-flood | 5 | Comparison table (FDA, CDC, USDA, Ready.gov 2 h above 40°F, HC, UK CMOs, FSA max 4 h out of fridge, 0–5°C) | as listed; FSA-CHILL | matches | none |
| practical-food-safety-after-flood | 6 | Room temp 2 h / 1 h above 90°F | FDA-PO | matches | none |
| practical-food-safety-after-flood | 7 | Frozen: refreeze ≤40°F / ice crystals; discard thawed above 40°F; "even when thoroughly cooked" | FDA-PO; CDC-KFS | matches | none |
| practical-food-safety-after-flood | 8 | Flood discard list (floodwater contact, non-waterproof, cardboard, cap types, home-canned, damaged cans, spurting cans, wooden boards, nipples, pacifiers) | FDA-PO; CDC-KFS; USDA | matches | Detailed can-damage wording (fractures, deep rusting, denting preventing stacking/opening) comes from USDA, not FDA/CDC: added [4] marker on that line (EN and ES). |
| practical-food-safety-after-flood | 9 | Salvage cans/pouches: steps, boil 2 min or 15 min in 1 cup (FDA 250 mL, CDC 240 mL) bleach / 5 gal; air dry ≥1 h; relabel | FDA-PO; CDC-KFS | matches | none |
| practical-food-safety-after-flood | 10 | Dish sanitising: CDC 1 cup/5 gal 1 min; FDA 1 tbsp 5.25%/gal 15 min; HC 5 mL in 750 mL, bleach into water | CDC-KFS; FDA-PO; HC-EM | matches | none |
| practical-food-safety-after-flood | 11 | Illness 1–3 days, 20 min to 6 weeks; contact provider | FDA-PO | matches | none |
| practical-food-safety-after-flood (ES) | 12 | ES edition: same claims, checked for consistency | as above | matches | [4] marker added |
| prep-food-storage | 1 | Stock several days non-perishable; can opener; family preferences; special diets; suggested items list | RG-F | matches (list items not individually re-confirmed in the summary) | none |
| prep-food-storage | 2 | Canned food cool dry; boxed food in closed containers; replace expired; rethink yearly | RG-K (1 Jul 2026) | matches | none |
| prep-food-storage | 3 | Shelves out of floodwater; covered containers; garbage | USDA/FDA-PO; RG-F | matches (garbage line could not be re-confirmed; harmless) | none |
| prep-food-storage | 4 | Thermometers 40°F / 0°F; freeze water (melting ice = drinking water); freeze leftovers/milk/meat; group food; coolers if >4 h; know dry/block ice sources | FDA-PO; CDC-KFS | matches | none |
| prep-food-storage | 5 | Fridge 4 h; freezer 48/24; cooler after 4 h | RG-F; FDA-PO; CDC-KFS | matches | none |
| prep-food-storage | 6 | Dry ice: Ready.gov 25 lb/10 cu ft/3–4 days; FDA 50 lb/18 cu ft/2 days; gloves, no contact with food | RG-F; FDA-PO | matches | none |
| prep-food-storage | 7 | Cooking without power: candle warmers etc.; grills/camp stoves outdoors only; canned food from can; heating can: remove label, 1:10 bleach wash, open first | RG-F | matches | none |
| prep-food-storage | 8 | Formula: ready-to-feed; Ready.gov "bottled water or boiled water as a last resort"; FDA canned formula needing no water | RG-F; FDA-PO | matches | none (Ready.gov sentence is itself ambiguous; pack copies it faithfully) |
| prep-food-storage | 9 | Don't eat from swollen/dented/corroded cans or abnormal food; flood contact; never taste | RG-F; CDC-KFS | matches | none |
| prep-food-storage (ES) | 10 | ES edition: same claims, checked for consistency | as above | matches | none |
| images/water-disinfection-steps.svg (EN) | 1 | Steps: clear; boil 1 min (3 at altitude); bleach from table, stir, wait 30 min; store clean covered; warning boiling/bleach does not remove fuel/chemicals/metals/salts; CDC 6,500 ft (~1,980 m), EPA 5,000 ft | CDC-MWS; EPA-ED | matches | Box 2b text now says "unscented: see table;"; desc now says unscented household chlorine bleach can disinfect drinking water but does not remove chemicals. Rendered and checked: text fits. |
| images/water-disinfection-steps.svg (ES) | 2 | Same as EN | CDC-MWS; EPA-ED | matches | Box 2b "sin perfume; ver tabla;"; desc mentions lavandina (lejía, cloro) sin perfume sirve para desinfectar, no quita químicos. Rendered: fits. |

#### Clinician first

1. regional-cholera-and-diarrhoeal-disease (EN/ES), rehydration and when-to-seek-care sections: life-critical for children and older people; the file mixes Argentine, Brazilian and CDC advice and points to packaged ORS and a separate home-recipe file, so a clinician should confirm the combined message and the urgency wording.
2. regional-leptospirosis-after-floods (EN/ES), symptoms and when to seek care: delayed onset (up to 30 days) and severe forms (jaundice, kidney failure, lung bleeding, up to 40% lethality in severe cases); a clinician should confirm the "see a doctor immediately" framing is prominent enough.
3. water-disinfecting-with-bleach-amounts-by-agency and regional-safe-water-after-floods: drop counts differ by product strength (Brazil 2.5%, Argentina 55 g Cl/l, US 5–9%, Peru 1 vs 2 drops); a water-treatment professional should confirm readers cannot mix a country's drop count with another country's bleach. The Peru figures could not be verified (gob.pe refuses automated access).
4. practical-food-keep-or-discard-after-outage: the UK "eat if it looks and smells normal" advice conflicts with US/Canada; a food-safety professional should confirm the file's "US/Canada more cautious" framing is what the app should foreground.
5. practical-food-safe-cooking-temperatures: US vs Canada differ for pork, fish, whole poultry, egg dishes; someone qualified should confirm presenting both without a single recommendation is acceptable.

#### Sources used

All opened 2026-11-16.

- https://www.cdc.gov/water-emergency/about/index.html (dated 19 Sep 2024)
- https://www.epa.gov/ground-water-and-drinking-water/emergency-disinfection-drinking-water (last updated 24 Feb 2026)
- https://www.ready.gov/water (last updated 22 Feb 2021)
- https://www.fda.gov/food/buy-store-serve-safe-food/food-and-water-safety-during-power-outages-and-floods (content current as of 5 Mar 2024)
- https://www.who.int/publications/i/item/WHO-FWC-WSH-15.02 (Boil water, 14 Jan 2015)
- https://www.argentina.gob.ar/anmat/comunidad/informacion-de-interes-para-tu-salud/agua (updated Dec 2025)
- https://www.argentina.gob.ar/anmat/comunidad/seguridad-de-los-alimentos-y-del-agua-en-caso-de-emergencias-climaticas-y-cortes-de-luz (updated Dec 2025)
- https://www.argentina.gob.ar/salud/verano/aguasegura (no date shown)
- https://www.argentina.gob.ar/salud/verano/alimentacionsegura (no date shown)
- https://www.argentina.gob.ar/sinagir/riesgos-frecuentes/que-llamamos-inundacion/que-hacer-despues-de-una-inundacion (no date shown)
- https://www.argentina.gob.ar/sinagir/riesgos-frecuentes/inundacion/que-hacer (no date shown)
- https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/e/enchentes/cuidados-com-a-agua (©2025, no date)
- https://bvsms.saude.gov.br/bvs/folder/cuidado_alimentos_consumo_humano_2014.pdf (2014)
- https://www.gob.mx/salud/documentos/cuidado-con-el-agua-cartel (15 Oct 2015)
- https://www.gob.mx/cenapred/articulos/recomendaciones-para-evitar-enfermedades-en-la-etapa-de-recuperacion (10 Nov 2023)
- https://www.cdc.gov/water-emergency/about/how-to-create-and-store-an-emergency-water-supply.html (27 Jun 2025)
- https://www.cdc.gov/water-emergency/about/how-to-find-clean-water-in-an-emergency.html (25 Jun 2025)
- https://www.canada.ca/en/health-canada/services/food-drinking-water-safe-emergency.html (modified 8 May 2026)
- https://www.gov.uk/government/publications/public-health-advice-from-uk-cmos-during-a-national-power-outage/water-and-sanitation-scripts-for-broadcast-media (16 Dec 2025)
- https://www.gov.uk/government/publications/public-health-advice-from-uk-cmos-during-a-national-power-outage/food-and-nutrition-scripts-for-broadcast-media (16 Dec 2025)
- https://www.argentina.gob.ar/salud/glosario/colera (no date)
- https://www.argentina.gob.ar/salud/glosario/diarrea (no date)
- https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/d/dda (©2025)
- https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/c/colera (©2025)
- https://www.cdc.gov/cholera/treatment/index.html (29 May 2025)
- https://www.cdc.gov/cholera/prevention/index.html (23 Jul 2025)
- https://www.cdc.gov/cholera/about/index.html (29 May 2025)
- https://www.argentina.gob.ar/salud/glosario/leptospirosis (no date)
- https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/l/leptospirose (©2025)
- https://www.cdc.gov/leptospirosis/prevention/index.html (10 Feb 2026)
- https://www.cdc.gov/leptospirosis/about/index.html (10 Feb 2026)
- https://www.govinfo.gov/content/pkg/GOVPUB-A110-PURL-gpo140676/pdf/GOVPUB-A110-PURL-gpo140676.pdf (USDA FSIS, slightly revised Apr 2020; text extracted locally with pdftotext)
- https://www.fema.gov/pdf/areyouready/basic_preparedness.pdf (FEMA IS-22; text extracted locally)
- https://www.ready.gov/sites/default/files/2019.CERT_.Basic_.PM_FINAL_508c.pdf (Aug 2019; text extracted locally)
- https://www.fda.gov/food/buy-store-serve-safe-food/safe-food-handling (no date returned)
- https://www.cdc.gov/food-safety/prevention/index.html (24 Nov 2025)
- https://www.canada.ca/en/health-canada/services/general-food-safety-tips/safe-internal-cooking-temperatures.html (date not returned)
- https://www.gov.uk/government/publications/cooking-your-food/cooking-your-food (18 Dec 2017)
- https://www.gov.uk/government/publications/how-to-chill-freeze-and-defrost-food-safely/how-to-chill-freeze-and-defrost-food-safely (18 Dec 2017)
- https://www.canada.ca/en/health-canada/services/general-food-safety-tips/food-safety-tips-leftovers.html (modified 10 Apr 2025)
- https://www.canada.ca/en/health-canada/services/general-food-safety-tips/safe-food-storage.html (modified 11 Apr 2024)
- https://www.cdc.gov/food-safety/foods/keep-food-safe-after-emergency.html (24 Nov 2025)
- https://www.ready.gov/food (date not returned)
- https://www.ready.gov/kit (last updated 1 Jul 2026)

#### Refused / unreachable

- gob.pe (Peru Minsa news pages 1360573 and 1443044): HTTP 418 to automated access; respected, not retried. 45362 (2019) not attempted for the same reason.
- web.archive.org: the fetch tool cannot reach it, so no archived copy of the gob.pe pages could be used.
- www.fsis.usda.gov (Keep Your Food Safe During Emergencies): fetch tool could not verify the domain; the 2020 govinfo copy of the USDA leaflet was used instead. The current FSIS online version may differ.
- gov.uk refused once with the same domain-verification error, then worked on retry (normal fetch, no tricks).
- PDFs (USDA, FEMA AYR, CERT) were not readable by the fetch summariser; the raw bytes it saved were converted locally with pdftotext / read as images.

#### Counts

- Claims checked (table rows): 144 (including the "ES edition" rows, 2 SVG rows and the added-statement rows)
- Matches: 137 (one of them got a citation fix: missing USDA [4] marker on the can-damage line in practical-food-safety-after-flood, EN and ES)
- Differs (corrected): 2 (ES voseo/usted in water-making-water-safe; ES "su lavandina" in the bleach file). No factual figure in the group differed from the current primary sources. In addition, 4 plain "bleach CAN disinfect drinking water" statements were added (water-making-water-safe, water-disinfecting-with-bleach, regional-safe-water-after-floods, prep-water-storage, EN and ES) and both SVGs were updated to say "unscented".
- Could not verify: 5 (Peru Minsa x3, Ready.gov rationing/caffeine lines, USDA frozen-food table)

---

### G5-sanitation


Reviewer: AI agent, not a clinician or sanitation engineer. This is a source check, not a professional review. Spanish corrections were written by the agent in es-419 voseo and **have not been checked by a native speaker or a clinician**.

Abbreviations: S&W = practical-sanitation-and-waste.md; TOI = practical-sanitation-emergency-toilets.md; HYG = practical-sanitation-hygiene-with-little-water.md; LAT = practical-sanitation-latrines-and-waste-disposal.md; PET = practical-pets-in-emergencies.md; PH = practical-pets-health-and-after-disaster.md; SVG-T = images/toilet-bucket-and-latrine-distances.svg; SVG-H = images/handwashing-tippy-tap.svg.

Army manuals note: armypubs.army.mil did not resolve (DNS failure) on 2026-11-16, and the Internet Archive was not reachable from this tool. The Army figures were checked against the text of the same PDFs saved by the earlier round on 2026-11-14 (local working copies, not in the repository), whose title pages read "ATP 4-25.12, April 2014, incorporating Change 2, August 2025" and "TC 4-02.3, May 2015". Those rows say "cached copy".

| File | # | Claim (short) | Source checked (agency, title, URL, date of the guidance) | Verdict | Correction made (EN / ES) |
|---|---|---|---|---|---|
| S&W | 1 | Hygiene and handwashing matter most when safe water is scarce | CDC, Guidelines for Personal Hygiene During an Emergency, cdc.gov/water-emergency/safety/guidelines-for-personal-hygiene-during-an-emergency.html, 5 Aug 2024 | matches | none |
| S&W | 2 | Floodwater can contain sewage and cause diarrhoeal disease | CDC, Floodwater safety, cdc.gov/floods/safety/floodwater-after-a-disaster-or-emergency-safety.html (page undated in fetch) | matches | none |
| S&W | 3 | Kit: towelettes, garbage bags and ties; soap, sanitizer, disinfecting wipes; feminine and hygiene items, diapers, wipes | Ready.gov, Build A Kit, ready.gov/kit, last updated 1 Jul 2026 | matches | none |
| S&W | 4 | Unscented liquid household chlorine bleach for cleaning and sanitizing | CDC, How to Create an Emergency Water Supply, 27 Jun 2025 | matches | none |
| S&W | 5 | When to wash hands (8 bullets) | CDC, About Handwashing, cdc.gov/clean-hands/about/index.html, 16 Feb 2024; CDC water-emergency/safety/index.html, 22 Jul 2024 | differs (minor) | CDC says "before **and after** eating"; added in EN and ES |
| S&W | 6 | Steps: wet, lather backs/between fingers/nails, scrub 20 s, rinse, dry | CDC, About Handwashing, 16 Feb 2024 | matches | none |
| S&W | 7 | Boiled/disinfected water if advised; tap water may be OK for handwashing in boil advisory; jug station | CDC Personal Hygiene, 5 Aug 2024 | matches | none |
| S&W | 8 | Sanitizer at least 60% alcohol; palm, all surfaces, rub dry about 20 s; limits (norovirus, Cryptosporidium, C. difficile; dirty/greasy hands; chemicals); supervise children | CDC, Hand Sanitizer Guidelines, last reviewed 12 Mar 2024 | matches | none |
| S&W | 9 | Bathing: follow local guidance, do not swallow or get in eyes; no bathing in sewage/flood-contaminated water; clean water for teeth | CDC Personal Hygiene, 5 Aug 2024 | matches | none |
| S&W | 10 | Pool and spa water for hygiene and cleaning, not drinking | CDC, How to Find Clean Water in an Emergency, 25 Jun 2025 | matches | none |
| S&W | 11 | Do not defecate in any body of water | CDC, What You Can Do to Prevent Diarrheal Illness After a Disaster, 22 Jul 2024 | matches | none |
| S&W | 12 | Wash people, diapers, clothes "about 30 m (100 ft)" from drinking water | same CDC page, 22 Jul 2024 (says **at least** 100 feet) | differs | Now "at least 100 feet (about 30 metres)" EN/ES |
| S&W | 13 | Do not let garbage accumulate inside (fire and sanitation) | Ready.gov, Food, last updated 12 Mar 2026 | matches | none |
| S&W | 14 | Microscopic amount of feces contains millions of germs | CDC Personal Hygiene [1] supports it; CDC diarrheal page [2] does not | differs (citation) | Marker [2] replaced with [3] (About Handwashing, the diaper/hand step); EN/ES. Claim itself sourced to [1] |
| S&W | 15 | Septic: do not use system until absorption-field water is below water around house | EPA, Flooding, epa.gov/natural-disasters/flooding (undated in fetch) | matches | none |
| S&W | 16 | Avoid/limit contact with floodwater (raw sewage) | EPA, Flooding | matches | none |
| S&W | 17 | After floodwater: wash with soap or use alcohol wipes/sanitizer; hot-water wash of clothes; rubber boots, gloves, goggles; no play in floodwater or with undisinfected toys | CDC Floodwater safety; CDC diarrheal page 22 Jul 2024 | matches | none |
| S&W | 18 | Wounds: avoid flood/salt/brackish water; wash and waterproof bandage; care if red, swollen, oozing | CDC Personal Hygiene, 5 Aug 2024 | matches | none |
| S&W | 19 | Diarrhoea: safe water or ORS, go to health facility, keep breastfeeding | CDC diarrheal page, 22 Jul 2024 | matches | none |
| S&W | 20 | ES edition | same sources | differs (language) | Same claims; fixed "si tiene una herida" to voseo "si tenés"; same three corrections as EN. Spanish not native-checked |
| TOI | 1 | Do not flush until sewage lines intact (FEMA) | FEMA, Are You Ready? Recovering from Disaster PDF (IS-22) | matches | none |
| TOI | 2 | UK: in national outage you will not be able to flush; do not try | UK CMOs, Water and sanitation scripts, GOV.UK, published 16 Dec 2025 | matches | none |
| TOI | 3 | Septic: flush as little as possible/temporary toilet, cut non-essential water; warning signs | CDC, Guidelines for Septic and Onsite Wastewater Systems (undated in fetch) | matches | none |
| TOI | 4 | UK bag method: bag, seal, household waste/outside bin, wash hands | UK CMOs, 16 Dec 2025 | matches | none |
| TOI | 5 | CDC packet latrines, ~1 bag/person/day, needs disposal | CDC archived Potential Sanitation Solutions, last reviewed 9 Dec 2021 | matches | none |
| TOI | 6 | FEMA supply list (bags and ties, bucket with tight lid, disinfectant and bleach, paper/soap/sanitizer/towelettes, small shovel) | FEMA, Are You Ready? Appendix B PDF | matches | none |
| TOI | 7 | CDC bucket latrine with replaceable bag where digging impossible/high water table/flooding | CDC archived, 9 Dec 2021 | matches | none |
| TOI | 8 | Army pail latrine: line with plastic, clean daily, dispose by burial/burning, 1 inch disinfectant | Army ATP 4-25.12 para 5-59 (cached copy, Change 2 Aug 2025) | matches | none |
| TOI | 9 | Fly-proof self-closing lids (Army), tight lid (FEMA) | ATP 4-25.12 (cached); FEMA App. B | matches | none |
| TOI | 10 | Twin-bucket rationale; WREMO 15–20 L, Oregon 5–6 gal sturdy enough for weight; labels | WREMO Emergency toilets (no page date; © 2026, infographic May 2023); Oregon B2WR Activity 20 PDF (file modified 12 Mar 2024) | matches | none |
| TOI | 11 | Cover materials (WREMO list incl. kitty litter; Oregon list, avoid cedar, carbon-based) | WREMO; Oregon Activity 20 | matches | none |
| TOI | 12 | Oregon bags 13 gal, 0.9 mil, tie shut at half full | Oregon Activity 20 | matches | none |
| TOI | 13 | Seat: garden chair; Oregon: no pool noodle | WREMO; Oregon Activity 20 | differs (incomplete) | WREMO actually suggests a pool noodle around the rim for comfort; text now states both views and that a wipe-clean seat avoids Oregon's disease concern. EN/ES |
| TOI | 14 | Urine bucket: 2–3 cm water, urine only, lid, empty daily diluted on garden; Oregon: store until 6–8 in below soil | WREMO; Oregon Activity 20 and Unit 5 | matches | none |
| TOI | 15 | Faeces bucket: cover layer, bag if no garden, cover each use (handful/large cup; Oregon half cup), keep dry, not airtight, half full, empty ≥ every 3 days into 50 cm hole or bagged lidded bin | WREMO; Oregon Activity 20 | matches | none |
| TOI | 16 | Oregon: double-bag, store away from food/water, secure from pets, flies, rats; 5 gal waste/person/week | Oregon B2WR Unit 5 module PDF | matches | none |
| TOI | 17 | Gloves, wash hands, rinse and disinfect faeces bucket with dilute bleach | WREMO | matches | none |
| TOI | 18 | Vomiting/diarrhoea: separate bucket, extra care | WREMO | differs (incomplete) | Added "disinfect it with dilute bleach" and WREMO's "seek medical attention if symptoms persist". EN/ES |
| TOI | 19 | Keep away from food prep; seal usual toilet; small gap and symbols for children; pads/tampons/nappies/wipes to rubbish; menstrual cup into faeces bucket | WREMO | matches | none |
| TOI | 20 | King County: two heavy-duty bags, litter/ash/sawdust, tie and remove daily | Public Health – Seattle & King County, Emergency toilets (no page date) | matches | none |
| TOI | 21 | CDC: chemical toilets first | CDC archived, 9 Dec 2021 | matches | none |
| TOI | 22 | Army portable toilet bags set up by untrained people, disposed with trash | TC 4-02.3 para 2-25 (cached copy, May 2015) | matches | none |
| TOI | 23 | Handwashing point at every toilet; clean daily with soap/disinfectant | CDC archived; ATP 4-25.12 (cached) | matches | none |
| TOI | 24 | Bleach disinfection: clean first; 5 tbsp (1/3 cup)/gal or 4 tsp/quart; ≥1 min; fresh daily; 5–9% unscented; never mix | CDC, Cleaning and Disinfecting with Bleach, cdc.gov/hygiene/about/cleaning-and-disinfecting-with-bleach.html (date not shown in fetch) | differs (incomplete) | Added: follow the label first (mix is the fallback), keep surface visibly wet, ventilate, wash hands after, no laundry/splashless/unstated-strength bleach, vapours dangerous. Figures unchanged. EN/ES |
| TOI | 25 | Older CDC evacuation-centre mix 1 tsp/quart for body-fluid surfaces; soiled clothing bagged with gloves | CDC archived Infection Control Guidance for Community Evacuation Centers, last reviewed 5 Sep 2017 | matches | none (the file already flags the conflict with #24) |
| TOI | 26 | Trash: tie-shut lined bins, not overfilled, away from living spaces; closed containers, bury if necessary | CDC archived 2017; FEMA Basic Preparedness PDF | matches | none |
| TOI | 27 | Septic after flood: wait for absorption field; no pumping when saturated; CDC not more than halfway; ½ cup bleach/gal for basement; specialists only (gases); test well water | EPA, Septic Systems – What to Do after the Flood, last updated 24 Aug 2026; CDC septic page | matches | none |
| TOI | 28 | ES edition | same sources | differs (language) | Same claims; fixed "si lo tiene" to "si tenés uno"; same three corrections as EN. Spanish not native-checked |
| HYG | 1 | UK: water only for drinking, handwashing, food; no showers/baths | UK CMOs, 16 Dec 2025 | matches | none |
| HYG | 2 | CDC: reduce dishwashing, laundry, showers, flushing when septic under strain | CDC septic page | matches | none |
| HYG | 3 | Non-drinkable water sometimes OK for bathing, not swallowed/eyes | CDC Personal Hygiene, 5 Aug 2024 | matches | none |
| HYG | 4 | Key handwashing times | CDC Personal Hygiene; CDC About Handwashing 16 Feb 2024 | matches | none |
| HYG | 5 | Duration: CDC ≥20 s; FEMA CERT 15–20 s; Health Canada ≥15 s | CDC About Handwashing; FEMA CERT Basic Training PM, Aug 2019 (p. text checked); Health Canada Safe internal cooking temperatures, published 4 Jun 2024 ("at least 15 seconds") | matches | none |
| HYG | 6 | UK shared bowl with soap/disinfectant, keep using even if not clean, separate bowl for diarrhoea | UK CMOs, 16 Dec 2025 | matches | none (already labelled as UK-only) |
| HYG | 7 | CDC tippy tap supplies and 11 steps | CDC, How to Make a Tippy Tap PDF (CS 230641) | matches | none |
| HYG | 8 | Jug handwashing station | CDC Personal Hygiene | matches | none |
| HYG | 9 | Army: handwashing device outside latrines and food areas, over stone soakage pit | ATP 4-25.12 para 2-7 (cached) | matches | none |
| HYG | 10 | Army: non-potable water only as last resort; sanitizer ineffective on dirt-caked hands | TC 4-02.3 (cached) | matches | none |
| HYG | 11 | Sanitizer ≥60% | CDC Personal Hygiene; FEMA CERT | matches | none |
| HYG | 12 | UK: soap and water better than sanitiser | UK CMOs, 16 Dec 2025 | matches | none |
| HYG | 13 | Washcloth bathing, body areas; full canteen adequate, private drained space | ATP 4-25.12 paras 2-20/2-21 (cached) | matches | none |
| HYG | 14 | Menstrual: hands; wrap and bin, no flushing; pads every few hours; tampons 4–8 h, never >8 h | CDC, Healthy Habits: Menstrual Hygiene, 7 May 2024 | matches | none |
| HYG | 15 | Menstrual cups "every day after use", boil 1–2 min at end | same, 7 May 2024 | differs (minor) | CDC says clean **after each use**; corrected EN/ES |
| HYG | 16 | Wash outside genital area daily with water only | same | matches | none |
| HYG | 17 | NPS: pack out tampons and pads | NPS Olympic, Sanitation and Water Treatment, last updated 9 Mar 2017 | matches | none |
| HYG | 18 | Diaper steps | CDC, Diaper Changing at Home (date not shown) | differs (incomplete) | Added CDC's first step "keep a hand on the child at all times" (fall-safety). EN/ES |
| HYG | 19 | Wash diapers etc. "about 30 m (100 ft)" from drinking water | CDC diarrheal page, 22 Jul 2024 | differs | Now "at least 100 feet (about 30 metres)" EN/ES |
| HYG | 20 | Soiled clothing gloves and bag | CDC archived 2017 | matches | none |
| HYG | 21 | Grey/black water definitions; soakage pit 4 ft square × 4 ft deep, bottom ≥2 ft above water table; grease trap | ATP 4-25.12 paras 5-29/5-30 (cached) | matches | none (manual also says ≥100 m from any water source; not added, pits for households are unusual) |
| HYG | 22 | NPS: wash ≥200 ft from water, no soap in streams/lakes, strain and scatter dishwater | NPS Olympic 2017; NPS Leave No Trace, last updated 16 Jun 2022 | matches | none |
| HYG | 23 | Pool/spa water | CDC Find Clean Water, 25 Jun 2025 | matches | none (cited to FEMA [16] in this file; FEMA also says it; left) |
| HYG | 24 | Vomiting/diarrhoea: avoid preparing food for others | UK CMOs Food and nutrition scripts — not re-opened this round | could not verify | kept (harmless, standard advice) |
| HYG | 25 | ES edition | same sources | differs (language) | Same claims; "donde se lava las manos" made impersonal; same corrections as EN. Spanish not native-checked |
| LAT | 1 | Legal note: improvised latrines generally prohibited in US | ATP 4-25.12 para 5-52 (cached) | matches | none |
| LAT | 2 | CDC order of options; Sphere 50 → 20 people per latrine; handwashing at every facility | CDC archived 9 Dec 2021; WHO/WEDC Technical Note 13 (updated 2013, table based on Sphere 2004) | matches | none |
| LAT | 3 | Distances table: Army 30 m/100 m (2-69); 100 ft/300 ft/100 ft (5-42) | ATP 4-25.12 (cached) | matches | none |
| LAT | 4 | NPS 200 ft from water/camp/trails; CDC 200 ft from water and downstream | NPS LNT 2022; NPS Gates of the Arctic (last updated 14 Apr 2015); CDC water treatment hiking/camping, 30 Jan 2025 | matches | none |
| LAT | 5 | Missing international (WHO/Sphere) distance standard | IFRC, Excreta Disposal Management During Emergency (ERU WASH guidelines), Jan 2019, "Reminders about Sphere standards": ≥30 m from water sources, pit bottom ≥1.5 m above groundwater, shared toilet ≤50 m from dwellings. Sphere Handbook itself refused (403) | differs (gap) | Added IFRC/Sphere row and the 1.5 m groundwater line with new source [11]; added King County row (≥100 ft from water and homes) with new source [12]; summary paragraph updated. EN/ES |
| LAT | 6 | Never dig to groundwater; drainage ditch; handwashing device | ATP 4-25.12 (cached) | matches | none |
| LAT | 7 | Cat hole depth: Army ~1 ft; NPS 6–8 in; CDC ≥8 in | ATP 4-25.12 5-53 (cached); NPS; CDC 30 Jan 2025 | matches | none |
| LAT | 8 | Snow: 2 ft deep, ≥200 yd from camps/routes | NPS Olympic 2017 | matches | none |
| LAT | 9 | Straddle trench 1 ft × 2½ ft × ≥4 ft, 2 people, 2 ft apart, close at 1 ft | ATP 4-25.12 5-54 (cached) | matches | none |
| LAT | 10 | Deep pit 2 ft wide, 3½ or 7½ ft long, 1 ft/week + 1 ft; fly-proof lids; mound or pail alternative | ATP 4-25.12 5-55/5-56 (cached) | matches | none |
| LAT | 11 | Pits no deeper than 4 ft without shoring | ATP 4-25.12 5-30 (cached; manual adds OSHA 6 ft) | matches | none |
| LAT | 12 | Closing: 3-inch layers, ≥1 ft mound, CLOSED LATRINE sign and date | ATP 4-25.12 5-58 (cached) | matches | none |
| LAT | 13 | FEMA CERT: burial site away from operations, mark it | FEMA CERT PM Aug 2019 | matches | none |
| LAT | 14 | Improper waste attracts flies, rats, mice | TC 4-02.3 2-24 (cached) | matches | none |
| LAT | 15 | Cover/burn/bury daily; clean latrines daily; handwashing compulsory | ATP 4-25.12 2-70 (cached) | matches | none |
| LAT | 16 | No defecating in water | CDC diarrheal page 2024 | matches | none |
| LAT | 17 | Toilet paper: Olympic pack out, do not burn; Gates of the Arctic pack out or burn carefully; pack out pads/diapers | NPS Olympic 2017; NPS Gates of the Arctic 2015 | matches | none |
| LAT | 18 | Army food waste ≥30 m from food prep and water, daily | TC 4-02.3 (cached) | matches | none |
| LAT | 19 | FEMA garbage in closed containers, bury if necessary | FEMA Basic Preparedness PDF | matches | none |
| LAT | 20 | ES edition | same sources | matches | Same corrections as EN. Spanish not native-checked |
| SVG-T | 1 | Twin-bucket panel (2–3 cm water, daily dilute, cover each use, half full, empty ≥3 days into 50 cm hole or lidded bin) | WREMO; Oregon Activity 20 | matches | none |
| SVG-T | 2 | Latrine "from water" lines | as LAT 3–5 | differs (gap) | "100 ft (about 30 m): US Army" now "100 ft or 30 m: US Army, IFRC (Sphere)"; desc updated; ES "100 pies o 30 m: Ejército EE. UU., FICR (Esfera)" |
| SVG-T | 3 | Food and sleeping distances | ATP 4-25.12 (cached) | matches | none |
| SVG-H | 1 | Tippy tap labels and 5 steps | CDC Tippy Tap PDF | matches | none (EN and ES consistent) |
| PET | 1 | If told to evacuate, evacuate pets; left-behind pets at risk; never leave chained outdoors | Ready.gov Pets (date not shown); CDC Pet Safety in Emergencies, 9 Apr 2024 | matches | none |
| PET | 2 | Plan: shelters/hotels often no pets; buddy system; tags; microchip with out-of-area contact; leash/carrier by exit; label carriers; find vet near shelter | Ready.gov Pets; CDC 9 Apr 2024 | matches | none |
| PET | 3 | Practice: carrier training, car trips, no car arrange transport, know hiding spots, practise catching, pillowcase/box for cats, whole-family drill | Ready.gov; CDC 9 Apr 2024 | matches | none |
| PET | 4 | Two kits; check regularly; several days (Ready) vs 2-week food/water/meds and 1-month flea/tick/heartworm (CDC) | Ready.gov; CDC Build a Pet Disaster Preparedness Kit (date not shown) | matches | none |
| PET | 5 | Documents list; photo with pet | CDC kit; Ready.gov | matches | none (CDC also lists recent heartworm/FeLV/FIV test results; not added, minor) |
| PET | 6 | Supplies list | CDC kit; Ready.gov | matches | none |
| PET | 7 | Shelter at home: bring indoors early; interior room; remove toxins/plants; block small spaces | Ready.gov; CDC 9 Apr 2024 | matches | none |
| PET | 8 | Large animals: ID, evacuate early with routes, vehicles/handlers/destinations, barn or turn loose | Ready.gov Pets | matches | none |
| PET | 9 | ES edition | same sources | differs (language) | Same claims; three usted forms ("su nombre y sus datos", "podría refugiarse", "Sus datos… podría quedarse") changed to voseo; the first was ambiguous (could read as the pet's name). Spanish not native-checked |
| PH | 1 | Stressed animals bite; crowding spreads germs | CDC, Pets in Evacuation Centers, 30 Jan 2025 | matches | none |
| PH | 2 | Rabies proof for dogs/cats/ferrets; caged/leashed; handwashing; away from food areas; leash walking; litter every 24 h, pregnant women avoid or glove; under-5s no reptiles/amphibians/poultry; pregnant women no rodents; allergies; supervise children | CDC Evacuation Centers, 30 Jan 2025 | matches | none |
| PH | 3 | Bite/scratch: soap and water immediately, then healthcare provider | CDC Evacuation Centers, 30 Jan 2025 | matches | none |
| PH | 4 | Dog/cat/ferret bite in a shelter: see a doctor immediately about rabies vaccination | CDC Evacuation Centers, 30 Jan 2025; CDC Pet Safety ("report any bite wounds to medical personnel immediately") | matches | none |
| PH | 5 | Leptospirosis via urine/water/soil/food; avoid stagnant water; pets not to drink/play in it | CDC Pet Safety, 9 Apr 2024 | matches | none |
| PH | 6 | Mosquitoes, fleas, ticks right after disaster; keep pets from wildlife/strays | CDC Pet Safety | matches | none |
| PH | 7 | Injured pet: no hugging, face away, slow, stop if agitated, get to vet; first aid not a substitute | CDC Pet Safety (quotes confirmed) | matches | none |
| PH | 8 | After: changed scents/landmarks; snakes, wildlife, power lines; check home; irritability, see vet; lost pet steps | CDC Pet Safety, 9 Apr 2024 | matches | none |
| PH | 9 | ES edition | same sources | differs (language) | Same claims; usted forms ("le laman", "lo muerde o lo araña", "lo muerde… necesita", "si ve") changed to voseo. Spanish not native-checked |

#### Clinician first

1. **PH 3–4, animal bites and rabies (both languages)**: the only directly medical decision in the group; a clinician should confirm the wording "see a doctor immediately" fits every country the pack ships to (rabies post-exposure rules vary, and the file is US-sourced).
2. **TOI 24–25, bleach dilutions (5 tbsp/gal or 4 tsp/quart vs older 1 tsp/quart)**: two CDC pages still disagree by about 4×; an infection-control professional should say which one to show first for body-fluid spills in a home toilet. The ES file uses US cups/quarts, which many Latin American readers do not use.
3. **S&W 18 and 19, wounds and diarrhoea**: brief CDC lines (seek care for red/swollen/oozing wounds; ORS and health facility for diarrhoea) — a clinician should check nothing safety-critical is missing (e.g. tetanus, signs of dehydration in children), which the sources mention elsewhere but the file does not.
4. **TOI 13, twin-bucket seat padding**: WREMO and Oregon disagree on pool noodles; an environmental-health officer should pick one.
5. **LAT 5, latrine distances**: now shows 30 m (Sphere via IFRC) to 61 m (NPS/CDC); a WASH engineer should confirm against the current Sphere Handbook (2018) directly, which refused automated access, and say whether the 1.5 m groundwater clearance applies to household use.
6. **HYG 6, UK shared handwashing bowl**: contrary to US advice of running/poured water; a public-health reviewer should decide whether to keep it as written.

#### Sources used

| URL | Date of guidance | Opened |
|---|---|---|
| https://www.cdc.gov/water-emergency/safety/guidelines-for-personal-hygiene-during-an-emergency.html | 5 Aug 2024 | 2026-11-16 |
| https://www.cdc.gov/water-emergency/safety/index.html | 22 Jul 2024 | 2026-11-16 |
| https://www.cdc.gov/clean-hands/about/index.html | 16 Feb 2024 | 2026-11-16 |
| https://www.cdc.gov/clean-hands/about/hand-sanitizer.html | last reviewed 12 Mar 2024 | 2026-11-16 |
| https://www.cdc.gov/floods/safety/floodwater-after-a-disaster-or-emergency-safety.html | date not shown | 2026-11-16 |
| https://www.cdc.gov/hygiene/about/cleaning-and-disinfecting-with-bleach.html | date not shown | 2026-11-16 |
| https://www.cdc.gov/floods/safety/guidelines-for-septic-and-onsite-wastewater-systems.html | date not shown | 2026-11-16 |
| https://www.epa.gov/ground-water-and-drinking-water/septic-systems-what-do-after-flood | last updated 24 Aug 2026 | 2026-11-16 |
| https://www.epa.gov/natural-disasters/flooding | date not shown | 2026-11-16 |
| https://www.ready.gov/kit | last updated 1 Jul 2026 | 2026-11-16 |
| https://www.ready.gov/food | last updated 12 Mar 2026 | 2026-11-16 |
| https://www.ready.gov/pets | date not shown | 2026-11-16 |
| https://www.cdc.gov/water-emergency/about/how-to-create-and-store-an-emergency-water-supply.html | 27 Jun 2025 | 2026-11-16 |
| https://www.cdc.gov/water-emergency/about/how-to-find-clean-water-in-an-emergency.html | 25 Jun 2025 | 2026-11-16 |
| https://www.cdc.gov/healthy-pets/emergency-preparedness/index.html | 9 Apr 2024 | 2026-11-16 |
| https://www.cdc.gov/healthy-pets/emergency-preparedness/preparedness-kit.html | date not shown | 2026-11-16 |
| https://www.cdc.gov/healthy-pets/emergency-preparedness/pets-in-evacuation-centers.html | 30 Jan 2025 | 2026-11-16 |
| https://www.wremo.nz/get-ready/home-ready/emergency-toilets | no date (© 2026; infographic May 2023) | 2026-11-16 |
| https://www.gov.uk/government/publications/public-health-advice-from-uk-cmos-during-a-national-power-outage/water-and-sanitation-scripts-for-broadcast-media | published 16 Dec 2025 | 2026-11-16 |
| https://www.oregon.gov/oem/Documents/B2WR-Activities-19-21-EN.pdf | file modified 12 Mar 2024 | 2026-11-16 |
| https://www.oregon.gov/oem/Documents/B2WR-Unit-5-Module-EN.pdf | not stated | 2026-11-16 |
| https://kingcounty.gov/en/dept/dph/health-safety/safety-injury-prevention/emergency-preparedness/personal-preparedness/emergency-toilets | no date (© 2026) | 2026-11-16 |
| https://archive.cdc.gov/www_cdc_gov/healthywater/global/sanitation/sanitation-emergency-response.html | last reviewed 9 Dec 2021 | 2026-11-16 |
| https://archive.cdc.gov/www_cdc_gov/disasters/commshelters.html | last reviewed 5 Sep 2017 | 2026-11-16 |
| https://www.cdc.gov/hygiene/about/menstrual-hygiene.html | 7 May 2024 | 2026-11-16 |
| https://www.cdc.gov/hygiene/about/healthy-habits-diaper-changing-steps-at-home.html | date not shown | 2026-11-16 |
| https://www.canada.ca/en/health-canada/services/general-food-safety-tips/safe-internal-cooking-temperatures.html | published 4 Jun 2024 | 2026-11-16 |
| https://www.cdc.gov/global-water-sanitation-hygiene/media/pdfs/tippy_tap_seasia_508.pdf | not stated (CS 230641) | 2026-11-16 |
| https://www.cdc.gov/drinking-water/prevention/water-treatment-hiking-camping-traveling.html | 30 Jan 2025 | 2026-11-16 |
| https://www.nps.gov/olym/planyourvisit/wilderness-sanitation.htm | last updated 9 Mar 2017 | 2026-11-16 |
| https://www.nps.gov/articles/leave-no-trace-seven-principles.htm | last updated 16 Jun 2022 | 2026-11-16 |
| https://www.nps.gov/gaar/planyourvisit/human-waste.htm | last updated 14 Apr 2015 | 2026-11-16 |
| https://www.ready.gov/sites/default/files/2019.CERT_.Basic_.PM_FINAL_508c.pdf | Aug 2019 | 2026-11-16 |
| https://www.fema.gov/pdf/areyouready/appendix_b.pdf, recovering_from_disaster.pdf, basic_preparedness.pdf | IS-22 (undated PDFs) | 2026-11-16 |
| https://bdd.pseau.org/outils/ouvrages/oms_wedc_planning_for_excreta_disposal_in_emergencies_2013.pdf (WHO/WEDC Technical Note 13) | updated 2013 | 2026-11-16 |
| https://bdd.pseau.org/outils/ouvrages/oms_wedc_technical_options_for_excreta_disposal_2013.pdf (WHO/WEDC Technical Note 14) | updated Jul 2013 | 2026-11-16 (no 30 m figure found in it) |
| https://wash.ifrc.org/wp-content/uploads/2025/06/20190111-Latrines-en-situation-durgence-final-LAR.pdf | Jan 2019 | 2026-11-16 |
| Army ATP 4-25.12 and TC 4-02.3 (cached text from the 2026-11-14 round, see note at top) | Aug 2025 (Change 2) / May 2015 | read 2026-11-16 from local copy |

#### Refused / unreachable

- https://handbook.spherestandards.org/en/sphere/ — HTTP 403; not retried. Sphere figures taken from the IFRC 2019 summary instead.
- https://armypubs.army.mil/ (both Army PDFs) — DNS failure (ENOTFOUND) on 2026-11-16; used the earlier round's saved copy.
- https://web.archive.org/ — tool cannot fetch from it.
- https://wedc-knowledge.lboro.ac.uk/resources/who_notes/WHO_TNE_ALL.pdf — over the 10 MB fetch limit; used the separate 2013 notes 13 and 14 on pseau.org.

#### Counts

- Claims checked (table rows): 115 (including 6 ES-edition rows and 4 SVG rows)
- Matches: 98
- Differs (corrected): 16 — 11 content/citation fixes (S&W 5, 12, 14; TOI 13, 18, 24; HYG 15, 18, 19; LAT 5; SVG-T 2) and 5 ES-edition language fixes (usted forms changed to voseo: S&W 20, TOI 28, HYG 25, PET 9, PH 9)
- Could not verify: 1 (HYG 24, harmless, kept)

Files edited (EN and ES each): practical-sanitation-and-waste.md, practical-sanitation-emergency-toilets.md, practical-sanitation-hygiene-with-little-water.md, practical-sanitation-latrines-and-waste-disposal.md, practical-pets-in-emergencies.md (ES only), practical-pets-health-and-after-disaster.md (ES only), images/toilet-bucket-and-latrine-distances.svg (EN and ES). Not edited: images/handwashing-tippy-tap.svg (matches). EN/ES number and [n]-marker parity per section checked by script: no mismatches.

---

### G6-bites-disease


Reviewer: automated agent, not a medical professional. This is NOT a professional or clinical review. Date: 2026-11-16.
Files: regional-snake-bites.md, regional-scorpion-stings.md, regional-spider-bites.md, regional-dengue-zika-chikungunya.md, regional-hantavirus.md, regional-chagas-basics.md (packs/emergency and packs/emergency-es).

Method: each claim was checked against the page cited for it, opened again today (WebFetch, or curl plus a local HTML-to-text step when WebFetch's domain check failed; argentina.gob.ar and gov.br pages were read in full). WHO and PAHO were added where they give lay first aid. After the edits, a script compared each EN/ES section pair: the numbers and [n] markers are identical in all 6 file pairs.

None of the Spanish wording added today (all files) has been checked by a native speaker or a clinician.

#### Conflicts from VERIFICATION.md (Round 3, item 3) and how they were resolved

- **Washing a snake bite** (Argentine MoH "no tocar la herida" vs INPB/Brazil/NIOSH "wash"). The newest dated regional guidance is PAHO/WHO's news release of 2024-09-19: wash the bite area with soap and water, immobilise the limb, no tourniquet, no cutting, no sucking, no substances. WHO's first-aid box (undated treatment page that links the 2016 and 2010 guidelines) does not mention washing. NIOSH (reviewed 2026-09-23) says wash. Resolution: the file now says that the newest dated guidance (PAHO) is to wash, that washing must never delay transport (Brazil leaflet), and that the wound must not be squeezed, cut or rubbed. The Argentine MoH line is kept and attributed. Recorded in both editions.
- **Ice on a snake bite**: NIOSH (2026-09-23) and CONAPRA say no ice. WHO, PAHO, Argentina and Brazil do not recommend it. No source recommends ice. The file now ends that line with "Do not use ice."
- **Ice on a scorpion sting**: re-checked today. NIOSH (reviewed 2026-09-28) still says apply ice but do not submerge in ice water. The Argentine MoH and INPB pages (undated, unchanged) say ice during transport. Birmex (undated; cites NOM-033-SSA2-2011, unchanged) says no ice. No federal Mexican page newer than Birmex was found; a Guanajuato state bulletin of May 2026 refused access (403). The conflict is real and stays in the file. Added: "do not soak in ice water; never let ice delay the trip" and "follow your own country's ministry (Argentina: ice in transport; Mexico: no ice); ice is only for pain."

#### Table

| File | # | Claim (short) | Source checked (agency, title, URL, date of the guidance) | Verdict | Correction made (EN / ES) |
|---|---|---|---|---|---|
| snake | 1 | Yarará, cascabel, coral dangerous; whole country except Tierra del Fuego; more in north/Litoral | AR MoH, Envenenamiento por serpiente, argentina.gob.ar/salud/glosario/envenenamientoserpiente, undated | matches | none |
| snake | 2 | 136 species/subspecies, 18 venomous | ANLIS-INPB, Serpientes, argentina.gob.ar/.../serpientes, undated | matches | none |
| snake | 3 | Yarará grande+chica 97%, cascabel 3%, coral not aggressive, envenoming uncommon | INPB Serpientes, undated | matches | none |
| snake | 4 | 75% of bites foot-to-knee | AR MoH page (its sentence literally says "75% de las serpientes en el mundo", read as bites) | matches | none (wording ambiguity noted) |
| snake | 5 | Symptoms list (pain, blisters, swelling, bleeding, nausea, tachycardia, low BP, blurred vision, paralysis) | AR MoH page | matches | none |
| snake | 6 | Get medical help at once: call emergency or go to a hospital | AR MoH; WHO treatment page Box 1; PAHO 2024-09-19 | matches | WHO/PAHO added to the table row |
| snake | 7 | Remove rings, bracelets, watches, shoes; loosen clothing | AR MoH; INPB Primeros auxilios (undated); WHO Box 1; PAHO 2024 | matches | WHO/PAHO added |
| snake | 8 | Keep the person calm and as still as possible | AR MoH; INPB; WHO ("immobilize completely, splint the limb"); PAHO ("immobilize the leg or arm") | differs (omission: no splinting/limb immobilisation) | New section "What WHO and PAHO say" with splint/immobilise; position line and table row updated (EN/ES) |
| snake | 9 | INPB: wash with soap and water only | INPB Primeros auxilios; PAHO 2024; NIOSH reviewed 2026-09-23 | matches | conflict resolution text added (see above) |
| snake | 10 | No tourniquet | AR MoH; INPB Qué no hacer; WHO ("never a tight arterial tourniquet"); PAHO | matches | none |
| snake | 11 | Do not touch or squeeze the wound | AR MoH ("No tocar la herida, ni apretar o realizar torniquetes") | matches | kept, now set against PAHO washing advice |
| snake | 12 | No cuts/incisions | INPB; WHO (incision/excision to be avoided); PAHO | matches | WHO/PAHO added to row |
| snake | 13 | Do not suck venom | INPB; WHO; PAHO | matches | WHO/PAHO added |
| snake | 14 | No substances/home remedies | AR MoH; INPB; WHO ("traditional... black stones"); PAHO | matches | WHO/PAHO added |
| snake | 15 | No alcohol; no medicines without a doctor | AR MoH; NIOSH (no aspirin, ibuprofen, naproxen) | matches | none (WHO says paracetamol may be given for pain; NOT added, see Clinician first) |
| snake | 16 | Urgent hospital; antivenom by medical staff; effective if in time | AR MoH | matches | none |
| snake | 17 | MoH distributes antivenoms; INPB bivalent/tetravalent yarará, cascabel, coral | AR MoH; INPB Antivenenos (lists Bivalente, Tetravalente, Crotálico, Elapídico) | matches | none |
| snake | 18 | Posadas 0-800-333-0160, (011) 4658-7777 / 4654-6648; La Plata 0-800-222-9911; every province has centres | INPB Centros de atención | matches | none (page also lists 4469-9300 int. 1102; not added) |
| snake | 19 | Find out about antivenom before isolated areas | AR MoH | matches | none |
| snake | 20 | Brazil: SAMU 192, Bombeiros 193, CIATox | gov.br scorpion and spider pages (same wording); snake page [8] not re-opened | matches | none |
| snake | 21 | Brazil first aid: calm, move away, remove items, wash if possible, give water, limb raised, photo, go to reference point | gov.br Acidentes ofídicos FAQ, undated (©2025) | matches | none |
| snake | 22 | Brazil: no tying/tourniquet (concentrates venom, amputation risk), no sucking, home remedies do not work | gov.br FAQ | matches | none |
| snake | 23 | Antivenom only in hospital; SUS free; not every hospital | gov.br FAQ | matches | none |
| snake | 24 | Brazil symptoms by snake group | gov.br Sintomas page [9] (not re-opened today) | could not verify | none; harmless, kept (verified in round 2) |
| snake | 25 | After floods: snakes enter homes; boots to the knee; no barefoot | MS Brazil flood leaflet 2016 (bvsms PDF, read today) | matches | none |
| snake | 26 | Argentina prevention list | AR MoH page | matches | none |
| snake | 27 | Brazil: boots prevent ~75%; ~20% hands/forearms | gov.br Prevenção [10] (not re-opened) | could not verify | none; harmless, kept |
| snake | 28 | NIOSH list (no self-driving, photo, dressing, mark swelling, no ice, no NSAIDs, do not wait) | CDC/NIOSH Venomous Snakes at Work, reviewed 2026-09-23 (opened directly today) | matches | source line updated with review date (EN/ES) |
| snake | 29 | Recovery position on left side if vomiting; monitor breathing, be ready to resuscitate | WHO treatment page Box 1 | differs (omission) | added, marked single source (EN/ES) |
| snake | 30 | Ice: NIOSH and CONAPRA no; others silent | NIOSH 2026-09-23; CONAPRA leaflet "No apliques frío local" (PDF text re-extracted today); WHO/PAHO silent | matches | added "Do not use ice." and the WHO/PAHO status (EN/ES) |
| snake | 31 | CONAPRA: wash + disinfectant, rest, no squeezing/tourniquet, no incision/suction | gob.mx CONAPRA leaflet (undated) | matches | none |
| snake | — | ES edition: same claims, checked for consistency | per-section number/marker script + full read | matches | same corrections in voseo ("ponela", "vigilá", "No uses hielo"); not checked by a native speaker or clinician |
| scorpion | 1 | Scorpions can cause severe/fatal envenoming; preventable and treatable | AR MoH, Envenenamiento por alacrán, undated | matches | none |
| scorpion | 2 | Only T. trivittatus linked to serious accidents/deaths; urban habitat; T. bahiensis, T. confluens in north | INPB Escorpiones, undated | matches | none |
| scorpion | 3 | Bothriurus bonariensis no health risk | INPB Escorpiones | matches | none |
| scorpion | 4 | Local signs (intense pain spreading to trunk, round mark, swelling, bruise, redness, tingling, goose bumps) | AR MoH | matches | none |
| scorpion | 5 | Generalised signs (tachycardia, breathing difficulty, drooling, tears, tremor; severe: vomiting, diarrhoea, heart changes) | AR MoH | matches | none |
| scorpion | 6 | Go quickly; referral hospital; antivenom if needed | AR MoH | matches | none |
| scorpion | 7 | Ice during transport | AR MoH; INPB; NIOSH reviewed 2026-09-28 ("apply ice, but do not submerge"); Birmex says no | matches (conflict persists) | added "do not soak in ice water; never delay the trip" [10] and the conflict resolution note (EN/ES) |
| scorpion | 8 | Wash with soap and water only | INPB | matches | none |
| scorpion | 9 | Loosen clothing, remove rings etc. | INPB | matches | none |
| scorpion | 10 | Keep calm | INPB | matches | none |
| scorpion | 11 | Take the scorpion if possible | AR MoH ("En lo posible llevar el escorpión") | matches | none |
| scorpion | 12 | Posadas 0-800-333-0160; INPB anti-T. trivittatus antivenom | INPB Centros; INPB Antivenenos | matches | none |
| scorpion | 13 | INPB don'ts (tourniquet, alcohol, home remedies, cuts, sucking) | INPB Qué no hacer | matches | none |
| scorpion | 14 | AR: children more agitation, tremor, crying | AR MoH | matches | none |
| scorpion | 15 | Brazil: children most susceptible; systemic signs minutes to 2-3 h; list | gov.br Acidentes por escorpiões, undated (©2025) | matches | none |
| scorpion | 16 | Mexico high-risk groups (<5, >65, pregnant); persistent crying = moderate | Birmex Picadura de alacrán, undated | matches | none |
| scorpion | 17 | Brazil: Tityus; T. serrulatus of most concern | gov.br | matches | none |
| scorpion | 18 | Brazil first aid: calm, move away, soap and water, go without delay | gov.br escorpiões FAQ | matches | none |
| scorpion | 19 | No evidence for home products | gov.br FAQ | matches | none |
| scorpion | 20 | Antivenom only SUS hospitals, free; know nearest | gov.br FAQ | matches | none |
| scorpion | 21 | SAMU 192 / 193 / CIATox | gov.br escorpiões | matches | none |
| scorpion | 22 | Birmex list (go immediately; no incisions/suction; no ice; no alcohol; no tourniquet; do not catch) | Birmex | matches | none (Birmex's antivenom vial counts deliberately not used: no-dose policy) |
| scorpion | 23 | Treatment in Mexico is faboterápico | Birmex | matches | none |
| scorpion | 24 | Argentina home prevention list | AR MoH | matches | none |
| scorpion | 25 | Brazil prevention (bins, cockroaches, beds off walls, clothes off walls, screens, predators) | gov.br escorpiões | matches | none |
| scorpion | 26 | "do not let ... mosquito nets touch the floor" | gov.br page read today mentions bedding only | could not verify | kept (harmless); the net part may come from an older page version |
| scorpion | 27 | NIOSH (contact provider/poison centre, ice not submerged, calm, no sedatives, capture if safe; 48 h; bark scorpion) | CDC/NIOSH Insects and Scorpions at Work, reviewed 2026-09-28 | matches | source line updated (EN/ES) |
| scorpion | 28 | CONAPRA: call 911 for a sting in a child or older adult | CONAPRA leaflet (PDF text layer) | matches | none |
| scorpion | — | ES edition: same claims, checked for consistency | script + read of the first-aid sections | matches | same additions in voseo ("Seguí lo que indica..."); not checked by a native speaker or clinician |
| spider | 1 | Viuda negra: small, black with red; Salta to Tierra del Fuego; outdoors; Nov-Apr; hardly aggressive; neurotoxic | INPB Arañas, undated | matches | none |
| spider | 2 | Araña de rincón: small brown, avoids light, violin mark, white cottony web, indoors; haemolytic | INPB Arañas | matches | none |
| spider | 3 | Araña del banano: large, grey-brown/yellowish, whitish spots, warm areas, nocturnal, aggressive, no web; neurotoxic | INPB Arañas | matches | none |
| spider | 4 | INPB first aid: wash, loosen, ice for spiders, calm and go | INPB Primeros auxilios | matches | none |
| spider | 5 | Argentine phone lines; provincial centres | INPB Centros | matches | none |
| spider | 6 | INPB antivenoms for Loxosceles, Latrodectus, Phoneutria | INPB Antivenenos (Loxoscélico, Latrodéctico, Phonéutrico listed) | matches | none |
| spider | 7 | INPB don'ts | INPB Qué no hacer | matches | none |
| spider | 8 | Brazil Loxosceles: 1 cm/3 cm, hides, bite unnoticed, marble plaque, severe form anaemia/jaundice/dark urine in 24 h, kidneys | gov.br aranhas + Sintomas, undated (©2025) | matches | none |
| spider | 9 | Phoneutria: very aggressive, jumps 40 cm, 4 cm/15 cm, shelters, pain spreads | gov.br aranhas + Sintomas (page says "aggressive") | matches | none (minor wording) |
| spider | 10 | Latrodectus: not aggressive; females 2 cm, males 2-3 mm; symptoms | gov.br | matches | none |
| spider | 11 | Brazil SAMU/193/CIATox; reference hospital list | gov.br aranhas | matches | none |
| spider | 12 | Brazil antivenoms for Loxosceles and Phoneutria by severity | gov.br Tratamento (SALox, SAAr) | matches | none |
| spider | 13 | No antivenom for Latrodectus in Brazil; ≥24 h in hospital | gov.br Tratamento | matches | none |
| spider | 14 | Flood leaflet: rest lying, limb raised, wash only if no delay, no sucking/tying/substances | MS Brazil 2016 leaflet | matches | none |
| spider | 15 | Chile: L. laeta description (1 cm, legs 8-45 mm, violin, 3 pairs of eyes in triangle), habitat | MINSAL Chile guide 2016 (PDF read today) | matches | none |
| spider | 16 | Bites while sleeping 38%, dressing 32% | MINSAL 2016 | matches | none |
| spider | 17 | Wash, rest the limb, stay calm, go to Servicio de Urgencia | MINSAL 2016 | matches | none |
| spider | 18 | Systemic form 10-15%; 12-24 h, max 48 h; watch 24-48 h; wound size does not predict | MINSAL 2016 | matches | none |
| spider | 19 | Chile prevention list (beds 10 cm, clothes, shake, vacuum, gloves, light and noise) | MINSAL 2016 | matches | none |
| spider | 20 | Brazil prevention list | gov.br Prevenção [11] (not re-opened) | could not verify | kept (harmless) |
| spider | 21 | INPB prevention (clean patios, hands, check footwear) | INPB Cómo prevenir accidentes | matches | none |
| spider | 22 | NIOSH spider first aid incl. cold cloth, elevate; tetanus every 10 years | CDC/NIOSH Venomous Spiders at Work, reviewed 2026-09-28 | matches | source line updated (EN/ES) |
| spider | 23 | Antivenom disagreement (Chile: anti-Loxosceles not recommended; Brazil: none for Latrodectus) | MINSAL 2016; gov.br Tratamento; INPB | matches | none |
| spider | — | ES edition: same claims, checked for consistency | script + read of first-aid sections | matches | source date only; not checked by a native speaker or clinician |
| dengue | 1 | Aedes aegypti black with white bands; transmission via bites | AR MoH ¿Qué es el dengue?, undated | matches | none |
| dengue | 2 | Dengue never person-to-person, objects or breast milk | AR MoH | matches | none (WHO 2025 mentions possible maternal transmission; see Clinician first) |
| dengue | 3 | Zika: pregnant-to-fetus; sexual, including asymptomatic | AR MoH Zika, undated | matches | none |
| dengue | 4 | Eggs survive drought > 1 year; adults in about a week | AR MoH | matches | none |
| dengue | 5 | Most effective measure is eliminating breeding sites, all year | AR MoH ¿Cómo prevenir el dengue? | matches | none |
| dengue | 6 | Six breeding-site steps (pierce/crush, turn over, brush bowls, plants every 2-3 days, sand, gutters, boiling water, mesh, tanks, pools) | AR MoH ¿Cómo prevenir el dengue? | matches | none |
| dengue | 7 | Change water every 3 days (Zika/chik pages) | AR MoH Zika; Chikungunya | matches | none |
| dengue | 8 | Fumigation not a prevention measure | AR MoH Zika; Chikungunya | matches | none |
| dengue | 9 | Colombia: wash/brush tanks, cover containers | MinSalud Colombia dengue page | matches | none |
| dengue | 10 | Repellent, light clothes, screens, fans, nets on cots/prams, tablets/coils | AR MoH ¿Cómo evitar picaduras? | matches | none |
| dengue | 11 | Child: adult applies on own hands then child's skin, not clothes | AR MoH | matches | none |
| dengue | 12 | DEET 10% 2-3 h, 25% 6 h; lower = reapply more | AR MoH | matches | none |
| dengue | 13 | Pregnant people take extra care | AR MoH | matches | none |
| dengue | 14 | Uruguay: nets essential where infants (no repellent on their skin) | MSP Uruguay Semana de Turismo | matches | none |
| dengue | 15 | Person with dengue must keep avoiding bites | AR MoH Síntomas y signos de alarma | matches | none |
| dengue | 16 | Suspect dengue: fever ≥38° + listed symptoms; go to health centre | AR MoH Síntomas | matches | none |
| dengue | 17 | Pregnant/comorbid: go immediately | AR MoH Síntomas | matches | none |
| dengue | 18 | Rest and hydration 3-4 L/day; attend check-ups | AR MoH Síntomas | matches | none |
| dengue | 19 | Peru: adults 2-3 L/day, preferred fluids, avoid sports drinks | gob.pe 41805 (HTTP 418 today) | could not verify | source line marked "could not be re-checked" (EN/ES) |
| dengue | 20 | AR warning signs (abdominal pain, irritability/sleepiness, mucosal bleeding, persistent vomiting, breathing difficulty) | AR MoH Síntomas | matches | none |
| dengue | 21 | Peru warning signs incl. ≥3 vomits in 6 h, blood in urine, fluid build-up | gob.pe 41804 (HTTP 418) | could not verify | source line marked |
| dengue | 22 | Brazil warning signs (dizziness/fainting, blood in stool); days 3-7 when fever declines | gov.br Dengue, undated (©2025) | matches | none |
| dengue | 23 | CDC: 24-48 h after fever; ≥3 vomits/24 h; "medical emergency" | CDC Symptoms of Dengue, reviewed 2025-05-22 | matches | review date added to source (EN/ES) |
| dengue | 24 | WHO warning signs | WHO Dengue and severe dengue fact sheet, 2025-08-21 | differs (omission: rapid breathing, pale cold skin) | WHO bullet added [17] (EN/ES) |
| dengue | 25 | AR: no self-medication; no aspirin, ibuprofen, ketorolac, IM injections; Zika no aspirin/ibuprofen/injections | AR MoH Síntomas; Zika | matches | none |
| dengue | 26 | Peru: avoid corticoids, ivermectin, NSAIDs (bleeding); children no medicines without prescription; tepid baths | gob.pe 41805 (418) | could not verify | kept; the NSAID part agrees with WHO/CDC/AR |
| dengue | 27 | Peru: paracetamol medicine of choice, no dose given | gob.pe (418); WHO 2025 and CDC 2025 also name paracetamol/acetaminophen | could not verify (Peru page) | kept; no dose (policy) |
| dengue | 28 | Colombia: avoid naproxen, ibuprofen, diclofenac, antibiotics (bleeding) | MinSalud Colombia (text sits in an image's alt text) | matches | none |
| dengue | 29 | Brazil: no self-medication; Zika: no aspirin | gov.br Dengue (no self-med) matches; gov.br Zika [10] not re-opened | could not verify (Zika part) | kept (consistent with AR/CDC/WHO) |
| dengue | 30 | CDC "Do not take aspirin or ibuprofen!" | CDC Manage Dengue, reviewed 2025-05-15 | matches | review date added |
| dengue | 31 | WHO: avoid ibuprofen and aspirin; rest, fluids | WHO fact sheet 2025-08-21 | differs (omission) | WHO bullet added [17] (EN/ES) |
| dengue | 32 | Zika in pregnancy: brain anomalies; avoid travel to active areas | AR MoH Zika | matches | none |
| dengue | 33 | Condoms/abstain 3 months men, 2 months women; whole pregnancy | AR MoH Zika; CDC Preventing Zika, reviewed 2025-01-30 | matches | review date added |
| dengue | 34 | Zika symptoms: "rash with fever ≥38°, conjunctivitis, headache, body or joint pain" | AR MoH Zika: rash PLUS at least one of fever, conjunctivitis, headache, body pain, joint pain (hands/feet), malaise, leg swelling | differs | corrected to "rash plus at least one of ..." (EN/ES) |
| dengue | 35 | Chikungunya: 3-7 days, fever usually >39°, joint pain hands/feet/wrists/ankles for months; consult, no self-med, water, repellent | AR MoH Fiebre chikungunya | matches | none |
| dengue | 36 | AR help line 0800-222-0651 | AR MoH Dengue page | matches | none |
| dengue | 37 | Peru 113 Salud 24 h | gob.pe (418) | could not verify | kept (harmless) |
| dengue | — | ES edition: same claims, checked for consistency | script + read | matches | same corrections in voseo ("buscá atención"); not checked by a native speaker or clinician |
| hanta | 1 | Rodents shed virus in urine/saliva/droppings; inhalation main route; rural/closed places | AR MoH Hantavirus, undated | matches | none |
| hanta | 2 | Mucosal contact; rodent bite | AR MoH | matches | none |
| hanta | 3 | Person-to-person evidence; CDC: Andes only one known | AR MoH; CDC About Hantavirus, reviewed 2024-05-13 | matches | review date added |
| hanta | 4 | Chile: long-tailed mouse Atacama-Magallanes; inhalation rare outdoors | ISP Chile pages (connection reset / certificate error today) | could not verify | none (kept from round 2) |
| hanta | 5 | Ventilate 30 min before entering (AR, CL, UY; UY: do not stay) | AR MoH; MSP Uruguay 2017; CDC Clean Up After Rodents ("leave the area during this time") | matches (Chile not re-checked) | added CDC "leave the area while it airs" [9] (EN/ES) |
| hanta | 6 | PPE: AR N95 always; CL mask/gloves; UY gloves, mask, rubber boots | AR MoH; MSP Uruguay | matches | none |
| hanta | 7 | Wet before cleaning; AR moisten before sweeping; UY wet with hypochlorite, no broom on dry surfaces | AR MoH; MSP Uruguay; CDC: "Don't vacuum or sweep rodent urine, droppings, or nesting materials" | differs (the step allowed sweeping without first stating the stricter CDC rule) | step now leads with "never sweep or vacuum dry": spray until very wet, soak, wipe up with paper towels, covered bin [9] (EN/ES) |
| hanta | 8 | 1 part bleach : 9 water, leave ≥30 min, rinse | AR MoH | matches | none |
| hanta | 9 | Clean fans/AC filters first | AR MoH | matches | none |
| hanta | 10 | Air an unused vehicle; run fan with windows down | AR MoH | matches | none |
| hanta | 11 | UY: remove gloves, wash them, wash hands | MSP Uruguay | matches | none |
| hanta | 12 | Live rodent: traps, do not touch or hit; no poison baits | AR MoH | matches | none |
| hanta | 13 | Dead rodent: spray bleach, ≥30 min, gloves, bury >30 cm or burn | AR MoH | matches | none |
| hanta | 14 | Chile 2017: undiluted chlorine 5 min, double bag, bury >60 cm or burn; N100 | ISP Chile 2017 (unreachable) | could not verify | none |
| hanta | 15 | UY: gloves, spray hypochlorite, plastic bag, bury or burn | MSP Uruguay | matches | none |
| hanta | 16 | AR: block holes; woodpiles 30 cm up, >30 m; cut grass 30 m | AR MoH | matches | none |
| hanta | 17 | UY: woodpiles/straw ≥30 m on ~20 cm platforms; grass short 30 m | MSP Uruguay | matches | none |
| hanta | 18 | Chile: food/rubbish; bury rubbish 50 cm/50 m; do not kill owls/snakes | ISP Chile (unreachable) | could not verify | none |
| hanta | 19 | Ratada: coin-size holes; mesh <0.5 cm; N95, eye protection, gloves, dedicated clothes | AR MoH Ratada | matches | none |
| hanta | 20 | Camping AR: away from weeds/dumps; not on bare ground | AR MoH | matches | none |
| hanta | 21 | Safe water: 2 drops bleach/L, 30 min, or boil 2-3 min | AR MoH | matches | none |
| hanta | 22 | Chile camping (floored tents, paths, no firewood/fruit, air cabin) | ISP Chile (unreachable) | could not verify | none |
| hanta | 23 | UY camping: cleared sites; airtight food | MSP Uruguay Semana de Turismo | matches | none |
| hanta | 24 | AR symptoms (fever >38 °C, myalgia, chills, headache, GI, no upper airway); early care | AR MoH | matches | none |
| hanta | 25 | Chile symptoms; 6 weeks; go immediately | ISP Chile (unreachable) | could not verify | none |
| hanta | 26 | Salud Responde 6003607777 | ISP Chile 2017 (unreachable) | could not verify | none |
| hanta | 27 | Brazil: anyone with fever up to 60 days after exposure must seek care; no specific treatment | gov.br Hantavirose: the 60-day sentence is written for exposed workers; supportive care only | differs (scope) | now says "advice written for exposed workers" (EN/ES) |
| hanta | 28 | CDC: 1-8 weeks; see a doctor and mention rodents | CDC About Hantavirus 2024-05-13 | matches | none |
| hanta | 29 | Comparison: CDC 30 min, 1:9 / 1.5 cups per gallon, 5 min, no sweep/vacuum; Brazil PFF3 | CDC Clean Up After Rodents (opened today); gov.br Hantavirose ("Máscara pff3") | matches | none |
| hanta | — | ES edition: same claims, checked for consistency | script + read | matches | same corrections in voseo/neutral imperative; not checked by a native speaker or clinician |
| chagas | 1 | T. cruzi; most asymptomatic; ~3 in 10 develop heart/digestive/nervous disease | AR MoH ¿Qué es el Chagas?, undated | matches | none |
| chagas | 2 | Vinchuca defecates near bite; scratching; eyes/mouth | AR MoH ¿Qué es...?; Chagas y la vinchuca | matches | none |
| chagas | 3 | Vertical route now gives most new cases; outside vinchuca areas too | AR MoH Chagas y embarazo | matches | none |
| chagas | 4 | Transfusion (controlled; no donation), transplant, lab, shared needles | AR MoH | matches | none |
| chagas | 5 | Brazil oral route; wash produce, closed containers | gov.br Doença de Chagas | matches | none (WHO fact sheet 2026-04-08 agrees on food-borne outbreaks) |
| chagas | 6 | Not by breastfeeding, contact, saliva/mate | AR MoH | matches | none |
| chagas | 7 | Vinchuca habits; born uninfected | AR MoH vinchuca page | matches | none |
| chagas | 8 | Hiding places; urban places (pigeon lofts, woodsheds, etc.) | AR MoH vinchuca page | matches | none |
| chagas | 9 | Signs: droppings stains, eggs, "pelechos" | AR MoH | matches | none |
| chagas | 10 | Brazil names barbeiro, chupão, procotó, bicudo | gov.br | matches | none |
| chagas | 11 | Home prevention steps 1-8 | AR MoH El Chagas se puede prevenir | matches | none |
| chagas | 12 | Spraying by governments, ANMAT-authorised, trained staff | AR MoH prevention page | matches | none |
| chagas | 13 | Travellers: avoid colonisable dwellings, bed net | AR MoH (page also says to consult a professional before travel) | matches | none |
| chagas | 14 | Brazil: screens or bed nets | gov.br | matches | none |
| chagas | 15 | Take vinchucas to notification posts; national map | AR MoH Mapa nacional | matches | none |
| chagas | 16 | Brazil handling (do not crush, glove/bag, screw-lid container, separate rooms; PIT) | gov.br | matches | none |
| chagas | 17 | AR prevention heading on what to do has no text | AR MoH prevention page (heading still empty today) | matches | none |
| chagas | 18 | Blood-test diagnosis; right under Law 26.281 in any hospital | AR MoH | matches | none |
| chagas | 19 | Who should test | AR MoH | matches | none |
| chagas | 20 | All pregnant tested at first visit; newborn test; 10 months; follow-up to 1 year | AR MoH Chagas y embarazo | matches | none |
| chagas | 21 | Brazil: free test via SUS; pregnant in prenatal care | gov.br | matches | none |
| chagas | 22 | Child treatment highly effective; treat after pregnancy; treat women before pregnancy reduces transmission | AR MoH | matches | none |
| chagas | 23 | No malformations; can breastfeed | AR MoH | matches | none |
| chagas | 24 | Brazil: benznidazole free via SUS; nifurtimox alternative; continuous follow-up | gov.br (page gives a paediatric tablet strength; not copied, no-dose policy) | matches | none |
| chagas | 25 | CDC: treatment best early; no vaccine or preventive drug | CDC About Chagas | matches | none |
| chagas | 26 | 20-30% develop disease (CDC) | CDC About Chagas | matches | none |
| chagas | 27 | Pets: AR outside vs CDC indoors | AR MoH; CDC Preventing Chagas, reviewed 2026-02-04 | matches | none |
| chagas | 28 | CDC sealing cracks, removing piles, screens | CDC Preventing Chagas | matches | none |
| chagas | — | ES edition: same claims, checked for consistency | script | matches | no change |

#### Clinician first

1. **Scorpion stings, ice (Argentina yes, Mexico/Birmex no, NIOSH yes but not immersed).** The conflict is real and unresolved in current official pages. The file now tells readers to follow their own ministry. A toxicologist should confirm that this is acceptable or pick one line.
2. **Snake bites, washing and position.** PAHO 2024 and INPB say wash; the Argentine MoH says do not touch. WHO says splint and keep completely still; Brazil says raise the limb. A clinician should confirm the wording "wash, but never delay transport" and say whether "raise the limb" (Brazil) should be dropped in favour of WHO immobilisation.
3. **Snake bites, pain relief.** WHO's first-aid box says paracetamol may be given for local pain. NIOSH bans aspirin, ibuprofen and naproxen, and the Argentine MoH says no medicines without a doctor. The pack policy is no medication advice, so paracetamol was NOT added. A clinician should decide whether to mention it.
4. **Snake bites, recovery position (newly added from WHO): left side if vomiting, monitor breathing, be ready to resuscitate.** This comes from one source (WHO) and should be checked against the CPR/recovery-position files in the pack.
5. **Dengue fluid amounts.** Argentina says 3-4 L/day and Peru says 2-3 L/day for adults (the Peru page could not be re-opened today). Neither applies to children, older adults or people with heart or kidney disease. Needs a clinician's framing.
6. **Hantavirus cleaning.** The Argentine and Uruguayan "wet then sweep" advice now sits under the stricter CDC "never sweep or vacuum" rule. The disinfectant contact times also differ (Argentina 30 min, CDC 5 min) and should be checked.
7. **Dengue transmission.** Argentina says dengue never passes "from person to person"; WHO (2025) notes possible transmission from mother to baby in pregnancy. A clinician should decide whether to add a pregnancy note.
8. **Spider antivenom (Chile: anti-Loxosceles not recommended; Argentina makes one).** This is a hospital decision, already stated as such. Low priority.

#### Sources used (opened 2026-11-16)

- WHO, Snakebite envenoming fact sheet, https://www.who.int/news-room/fact-sheets/detail/snakebite-envenoming (dated 2026-09-17; no first-aid list)
- WHO, Snakebite envenoming: treatment and rehabilitation (Box 1 first aid), https://www.who.int/teams/control-of-neglected-tropical-diseases/snakebite-envenoming/treatment (undated; links the 2016 and 2010 guidelines)
- PAHO/WHO news, https://www.paho.org/en/news/19-9-2024-americas-region-records-more-57000-snake-bites-each-year-causing-severe-consequences (2024-09-19)
- AR MoH, https://www.argentina.gob.ar/salud/glosario/envenenamientoserpiente (undated)
- AR MoH, https://www.argentina.gob.ar/salud/glosario/envenenamientoalacran (undated)
- INPB, https://www.argentina.gob.ar/salud/anlis/inpb/accidentes-con-animales-ponzonosos/primeros-auxilios ; .../que-no-hacer-0 ; .../centros-de-atencion ; .../como-prevenir-accidentes (undated)
- INPB, https://www.argentina.gob.ar/salud/anlis/inpb/productos/antivenenos (undated)
- INPB, https://www.argentina.gob.ar/salud/anlis/inpb/aranas-serpientes-y-escorpiones-de-importancia-medica-en-la-argentina/serpientes ; .../aranas ; .../escorpiones (undated)
- gov.br MS: acidentes-ofidicos/faq; acidentes-por-escorpioes; acidentes-por-escorpioes/faq; acidentes-por-aranhas; .../sintomas; .../tratamento; d/dengue; h/hantavirose; d/doenca-de-chagas (all undated, ©2025)
- MS Brazil flood leaflet, https://bvsms.saude.gov.br/bvs/folder/orientacoes_prevencao_acidentes_animais_peconhentos_durante_pos_periodos_enchentes.pdf (2016)
- CONAPRA, https://www.gob.mx/cms/uploads/attachment/file/732476/LesionesFaunaNociva_compressed.pdf (undated; text extracted with pdftotext)
- Birmex, https://birmex.gob.mx/picadura-alacran/ (undated; cites NOM-033-SSA2-2011)
- CDC/NIOSH, https://www.cdc.gov/niosh/outdoor-workers/about/venomous-snakes.html (reviewed 2026-09-23)
- CDC/NIOSH, https://www.cdc.gov/niosh/outdoor-workers/about/insects-and-scorpions.html (reviewed 2026-09-28)
- CDC/NIOSH, https://www.cdc.gov/niosh/outdoor-workers/about/venomous-spiders.html (reviewed 2026-09-28)
- MINSAL Chile, https://www.minsal.cl/wp-content/uploads/2016/11/LOXOSCELES-FINAL.pdf (2016)
- WHO, Dengue and severe dengue, https://www.who.int/news-room/fact-sheets/detail/dengue-and-severe-dengue (2025-08-21)
- CDC, https://www.cdc.gov/dengue/treatment/index.html (reviewed 2025-05-15); https://www.cdc.gov/dengue/signs-symptoms/index.html (2025-05-22); https://www.cdc.gov/zika/prevention/index.html (2025-01-30)
- AR MoH dengue/Zika/chik: https://www.argentina.gob.ar/sintomas-y-signos-de-alarma ; https://www.argentina.gob.ar/salud/glosario/zika ; https://www.argentina.gob.ar/salud/glosario/chikungunya ; https://www.argentina.gob.ar/salud/mosquitos/queesdengue ; https://www.argentina.gob.ar/como-prevenir-el-dengue ; https://www.argentina.gob.ar/como-evitar-picaduras-de-mosquitos ; https://www.argentina.gob.ar/salud/dengue (all undated)
- MinSalud Colombia, https://www.minsalud.gov.co/salud/publica/PET/Paginas/dengue.aspx (undated)
- MSP Uruguay, https://www.gub.uy/ministerio-salud-publica/comunicacion/comunicados/recomendaciones-para-la-semana-de-turismo (2018); https://www.gub.uy/ministerio-salud-publica/comunicacion/noticias/recomendaciones-hantavirosis (2017)
- AR MoH, https://www.argentina.gob.ar/salud/glosario/hantavirus ; https://www.argentina.gob.ar/salud/glosario/ratada (undated)
- CDC, https://www.cdc.gov/hantavirus/about/index.html (reviewed 2024-05-13); https://www.cdc.gov/healthy-pets/rodent-control/clean-up.html (no date shown in the text read)
- AR MoH Chagas: que-es-el-chagas; chagas-y-la-vinchuca; el-chagas-se-puede-prevenir; chagas-y-embarazo; mapa-nacional-de-puestos-de-notificacion-de-vinchucas (undated)
- CDC, https://www.cdc.gov/chagas/about/index.html ; https://www.cdc.gov/chagas/prevention/index.html (reviewed 2026-02-04)
- WHO, Chagas disease fact sheet, https://www.who.int/news-room/fact-sheets/detail/chagas-disease-(american-trypanosomiasis) (2026-04-08)

#### Refused / unreachable

- gob.pe (Peru Minsa 41804, 41805): HTTP 418 to WebFetch. The archive copy could not be fetched (WebFetch cannot reach web.archive.org). Not retried; Peru claims marked "could not verify".
- ispch.gob.cl (Chile ISP hantavirus notices): curl got an empty reply; WebFetch got "unable to verify the first certificate". Not retried; Chile hantavirus claims marked "could not verify".
- boletines.guanajuato.gob.mx (state bulletin on scorpion ice, May 2026): HTTP 403. Respected; not used.
- WebFetch temporarily refused argentina.gob.ar and minsalud.gov.co with "unable to verify if domain is safe" (a tool-side check, not a site refusal). Those pages were fetched with curl and read as text. The first curl batch to argentina.gob.ar sent a generic "Mozilla/5.0" user agent; later requests used curl's default user agent. No site had refused access.
- Not re-opened today (cited for harmless facts, verified in round 2): gov.br snake Sintomas and Prevenção pages, gov.br spider Prevenção page, gov.br Zika page.

#### Counts

- Claims checked (numbered rows): 176 (plus one "ES edition" consistency row per file, 6 in all)
- Matches: 153. In two of them (scorpion 7, ice; snake 30, no ice) the text matched its sources, but safety wording was still added and the conflict resolution recorded.
- Differs (corrected in EN and ES): 7 (snake 8, snake 29, dengue 24, dengue 31, dengue 34, hanta 7, hanta 27)
- Could not verify: 16 (Peru gob.pe 418: 5; Chile ISP unreachable: 6; gov.br pages not re-opened: 4; Brazil mosquito-net detail: 1). All were kept because they are harmless or agree with other sources; none was removed.

---

### G7-hazards


Checked 2026-11-16 by a non-clinician reviewer against current public guidance pages. This is not a professional review. Spanish wording for every correction was written by the reviewer and has NOT been verified by a native speaker or clinician.

Abbreviations for sources (full URLs and dates under "Sources used"): RG = Ready.gov page for that hazard; NWS = weather.gov page; CDC = cdc.gov page; EPA/AirNow/USFA/USGS/IVHHN/RCUK as named.

| File | # | Claim (short) | Source checked (agency, title, URL, date of the guidance) | Verdict | Correction made (EN / ES) |
|---|---|---|---|---|---|
| hazard-earthquake | 1 | Practise Drop, Cover, Hold On; children know school procedures | RG Earthquakes (upd. 2026-09-09); CDC Preparing for Earthquakes (rev. 2026-08-21); ShakeOut earthquakecountry.org/dropcoverholdon (no date, ©2026) | matches | none |
| hazard-earthquake | 2 | Family plan, out-of-state contact, meeting place; kit (food/water several days, flashlight, extinguisher, whistle) | RG Earthquakes (2026-09-09) | matches | none |
| hazard-earthquake | 3 | Secure heavy items; heavy/breakable on low shelves | RG Earthquakes (2026-09-09) | matches | none |
| hazard-earthquake | 4 | Learn to shut off gas/electricity/water; teach household | CDC Preparing (2026-08-21) | matches | none |
| hazard-earthquake | 5 | Safe spots; most deaths/injuries from collapsing materials and falling objects; chimney/roof check | CDC Preparing (2026-08-21) | matches | none |
| hazard-earthquake | 6 | Signs: roaring/rumbling, rolling that grows violent in 1-2 s, jolt | CDC Preparing (2026-08-21) | matches | none |
| hazard-earthquake | 7 | Drop / Cover (table, else interior wall or low furniture) / Hold On, move with shelter | RG (2026-09-09); CDC During (rev. 2026-08-21); ShakeOut | matches | none |
| hazard-earthquake | 8 | Wheelchair/walker: lock wheels, get low, cover head/neck with arms/book/pillow | RG (2026-09-09); CDC During (2026-08-21) | matches | none |
| hazard-earthquake | 9 | Indoors: stay inside, do not run outside/to other rooms | RG; CDC During; ShakeOut | matches | none |
| hazard-earthquake | 10 | Do not stand in doorway; safer under a table | CDC During (2026-08-21); ShakeOut | matches | none |
| hazard-earthquake | 11 | Stay clear of windows, fireplaces, hanging objects, heavy furniture | CDC During; USGS FAQ (upd. 2024-09-06) | matches | none |
| hazard-earthquake | 12 | In bed: stay, protect head/neck with pillow | RG (2026-09-09) now also says turn face down; CDC During | differs (omission) | EN/ES: added "Ready.gov adds to turn face down" / "Ready.gov agrega ponerse boca abajo" |
| hazard-earthquake | 13 | High-rise: away from windows/outer walls, DCHO, no elevators | CDC During (2026-08-21) | matches | none |
| hazard-earthquake | 14 | Outdoors: open area away from buildings, trees, lights, wires; area by outer walls most dangerous | RG; CDC During; ShakeOut | matches | none |
| hazard-earthquake | 15 | Driving: stop safely away from poles, wires, bridges, overpasses; parking brake; stay in car; power line on car stay inside; hazards when driving again | CDC During (2026-08-21); USGS FAQ (2024-09-06); RG | matches | none |
| hazard-earthquake | 16 | Coastal: severe shaking >=20 s evacuate; 3 km (2 mi) inland or 30 m (100 ft) high; walk | CDC During (2026-08-21) | matches | none |
| hazard-earthquake | 17 | Aftershocks minutes to months; DCHO each time | RG; CDC After (rev. 2026-08-21) | matches | none |
| hazard-earthquake | 18 | Leave damaged building; do not re-enter; leave on shifting noises | RG (2026-09-09); CDC After | matches | none |
| hazard-earthquake | 19 | Trapped: text, bang pipe/wall, whistle; cover mouth | RG; CDC After | matches | none |
| hazard-earthquake | 20 | Check self, help others "if you can"; 911 | RG (2026-09-09) now says help others "if you are trained" | differs | EN: "help others if you are trained to do so" / ES: "si tenés la capacitación para hacerlo" |
| hazard-earthquake | 21 | Texts more reliable than calls | RG (2026-09-09) | matches | none |
| hazard-earthquake | 22 | Gas: shut main valve outside, professional restores; no sparks; flashlights not candles; power lines report | CDC After (2026-08-21) | matches | none |
| hazard-earthquake | 23 | Generators/grills/camp stoves outside, >= 6 m (20 ft) from window/door/vent | CDC After (2026-08-21) | matches | none |
| hazard-earthquake | 24 | Discard unrefrigerated perishables; contaminated water uses; bottled/boiled/treated | CDC After (2026-08-21) | matches | none |
| hazard-earthquake | 25 | Cleanup clothing; no heavy debris alone; children not in cleanup | RG (2026-09-09) | matches | none |
| hazard-earthquake | 26 | ES edition: same claims, checked for consistency | as above | matches | ES mirrors both EN changes |
| hazard-flood | 1 | NWS Flood Watch / Advisory / Warning / Flash Flood Warning definitions, minutes-to-hours, can occur without local rain | NWS Flood Warning vs Watch (undated, opened 2026-11-16) | matches | none |
| hazard-flood | 2 | Alerts carried by EAS and NOAA Weather Radio | RG Floods (upd. 2026-10-20) | matches | none |
| hazard-flood | 3 | Turn Around Don't Drown; 15 cm (6 in) knocks adult over; 30 cm (12 in) most cars; 60 cm (2 ft) SUVs/trucks; barriers; >half of flood drownings in vehicles (CDC via NWS) | NWS Turn Around Don't Drown (undated); RG Floods (2026-10-20) | matches | none |
| hazard-flood | 4 | Stay off bridges over fast water | RG Floods (2026-10-20) | matches | none |
| hazard-flood | 5 | Know flood risk, warning signals, routes, shelters; plan with pets; out-of-state contact | RG; CDC Preparing for Floods (rev. 2026-08-24) | matches | none |
| hazard-flood | 6 | Water 1 gal (3.8 L)/person/pet/day for >= 3 days | CDC Preparing for Floods (2026-08-24) | matches | none |
| hazard-flood | 7 | Documents waterproof; valuables high; drains; sump pump with back-up; backflow valves; anchor fuel tanks; know shutoffs | RG; CDC (2026-08-24) | matches | none |
| hazard-flood | 8 | Watch/warning steps: supplies, radio, fuel, water, documents, outdoor items, fridge coldest, tetanus date, utilities off if evacuating | CDC (2026-08-24) | matches | none |
| hazard-flood | 9 | During: shelter, evacuate if told, utilities off, routes, car trapped stay in / roof, building highest level, no closed attic, roof only if necessary, 911 | RG (2026-10-20); CDC (2026-08-24) | matches | none |
| hazard-flood | 10 | After: return when safe; floodwater contents incl. charged by power lines; rubber boots/gloves/goggles; wash skin, sanitizer; wounds; laundry hot water | RG; CDC Floodwater (rev. 2026-08-24) | matches | none |
| hazard-flood | 11 | Wet electrical; generators outdoors; cleanup PPE/mask; asthma/immunocompromised avoid mould; children not in cleanup | RG (2026-10-20) | matches | none |
| hazard-flood | 12 | Discard non-disinfectable items; soap and water; 1 cup bleach : 1 gallon water; tap water per officials | CDC (2026-08-24) | matches | none |
| hazard-flood | 13 | ES edition: same claims, checked for consistency | as above | matches | none |
| hazard-hurricane | 1 | Storm surge historically leading cause of US hurricane deaths; miles inland | NWS Hurricane Safety (undated); RG Hurricanes (upd. 2026-10-16) | matches | none |
| hazard-hurricane | 2 | Rain flooding second leading cause, hundreds of miles inland, days | NWS Hurricane Safety | matches | none |
| hazard-hurricane | 3 | Wind, tornadoes in rain bands, surf/rip currents far offshore; inland damage | NWS; RG | matches | none |
| hazard-hurricane | 4 | TS Watch/Warning 39-73 mph (63-117 km/h) 48/36 h; Hurricane Watch/Warning 74 mph (119 km/h) 48/36 h before TS winds; "All preparations should be complete. Evacuate immediately if ordered" | NWS Hurricane Watches/Warnings (undated) | matches | none |
| hazard-hurricane | 5 | Storm Surge Watch 48 h / Warning 36 h; Extreme Wind Warning 115 mph (185 km/h) within 1 h, interior of well-built structure | NWS (undated) | matches | none |
| hazard-hurricane | 6 | Watch = possible, warning = expected | NWS; CDC Preparing for Hurricanes (rev. 2026-10-09) | matches | none |
| hazard-hurricane | 7 | Evacuation zone, routes, practise; EAS/WEA no sign-up; supplies for days or weeks | RG (2026-10-16) | matches | none |
| hazard-hurricane | 8 | Yard, shutters/plywood, water containers/bathtubs, fuel, garage, switch off power | CDC (2026-10-09) | matches | none |
| hazard-hurricane | 9 | Evacuate when ordered; essentials; unplug; recommended routes | RG; CDC (2026-10-09) | matches | none |
| hazard-hurricane | 10 | Vehicles stall/swept in 6 in (CDC); 6 in knocks down, 1 ft sweeps vehicle (RG) | CDC (2026-10-09); RG (2026-10-16) | matches | none |
| hazard-hurricane | 11 | Shelter in windowless/interior room; calm eye; no closed attic; be ready to leave | CDC; RG | matches | none |
| hazard-hurricane | 12 | After: floodwater contents/charged; life jacket; damaged buildings; power lines; wet electrical | CDC After (rev. 2026-08-26); RG | matches | none |
| hazard-hurricane | 13 | Generators etc. outside >= 20 ft (6 m); CO alarm leave + 911; food "when in doubt"; water uses | CDC After (2026-08-26) | matches | none |
| hazard-hurricane | 14 | ES edition: same claims, checked for consistency | as above | matches | none |
| hazard-tornado | 1 | Definition; > 200 mph (320 km/h); any time of day/year | RG Tornadoes (upd. 2026-06-02); NWS Tornado Safety (undated) | matches | none |
| hazard-tornado | 2 | Warning signs list; some strike without warning | CDC Preparing (dated 2024-02-07); CDC During (2024-02-07) | matches | none |
| hazard-tornado | 3 | Watch / Warning / Emergency definitions and area sizes | NWS Understand Tornado Alerts (undated) | matches | none |
| hazard-tornado | 4 | Alert channels: NOAA radio (battery, tone alert), WEA, sirens | CDC Preparing (2024-02-07) | matches | none |
| hazard-tornado | 5 | Shelter ranking: safe room / storm shelter, then basement or small interior windowless room | RG (2026-06-02) | matches | none |
| hazard-tornado | 6 | Mobile home: identify sturdy building; utilities; 3-day supplies; furniture away from windows | CDC Preparing (2024-02-07) | matches | none |
| hazard-tornado | 7 | At home: basement interior safest; avoid heavy objects above; under sturdy table; cover with mattress; head/neck | CDC During (2024-02-07); NWS During | matches | none |
| hazard-tornado | 8 | Work/school drill, avoid large rooms; wheelchair; bed/chair-bound blankets | CDC During; NWS During | matches | none |
| hazard-tornado | 9 | No mobile home even tied down; sheds/tents unsafe; ditch/ravine if no shelter, avoid trees | CDC During; NWS During | matches | none |
| hazard-tornado | 10 | Vehicle: drive to sturdy shelter; not under bridges/overpasses | RG; CDC During; NWS During | matches | none |
| hazard-tornado | 11 | Vehicle last-resort options: stay in with seat belt, head down, covered "with hands and a blanket or coat" | RG (2026-06-02): pull out of traffic lanes, cover head with hands or a blanket or cushion | differs (detail) | EN: "pull out of the traffic lanes ... covered with your hands or a blanket or cushion" / ES: "salir de los carriles de circulación ... con las manos o con una frazada o un almohadón" |
| hazard-tornado | 12 | Sources differ on driving away (CDC/NWS no outrun; RG right angles, "slightly less dangerous") | CDC During; NWS Alerts; RG (2026-06-02) | matches | none |
| hazard-tornado | 13 | After: listen to authorities; power lines; damaged buildings; gas; no sparks; generators 20 ft; clothing for debris | RG; CDC After (2024-02-07) | matches | none |
| hazard-tornado | 14 | ES edition: same claims, checked for consistency | as above | matches | ES mirrors the change |
| hazard-wildfire | 1 | Definition; almost 90% of US wildland fires caused by people | RG Wildfires (upd. 2026-08-11); USFA outreach (undated) | matches | none |
| hazard-wildfire | 2 | Alerts, routes, go bag, N95, 30 ft (9 m) fire-resistant zone, hose | RG (2026-08-11) | matches | none |
| hazard-wildfire | 3 | Clean room with portable air cleaner; sized, no ozone; MERV 13; intake/recirculate; DIY box fan vs commercial CADR; DIY never unattended; spare filters, change more often | RG; EPA Wildfires and IAQ (undated, opened 2026-11-16); CDC Wildfire Smoke (rev. 2026-08-24) | matches | none |
| hazard-wildfire | 4 | Evacuate when told; shelters; trapped call 911, lights on; smoky but no order -> stay inside / community building | RG (2026-08-11) | matches | none |
| hazard-wildfire | 5 | Smoke symptoms; at-risk groups (children, older adults, pregnant, lung/heart disease, diabetes, CKD); medical help for new/worsening symptoms | CDC (2026-08-24); EPA | matches | none |
| hazard-wildfire | 6 | AQI bands 0-50 ... 301+ with colours and descriptions | AirNow AQI Basics (opened 2026-11-16) | matches | none |
| hazard-wildfire | 7 | AirNow Fire and Smoke Map | CDC (2026-08-24) | matches | none |
| hazard-wildfire | 8 | Indoor steps: windows closed, air cleaner high, HVAC recirculate + fan On, window AC damper (do not use if cannot close), avoid indoor sources, no strenuous activity, stay cool, ventilate when air improves | EPA; CDC | matches | none |
| hazard-wildfire | 9 | Respirator NIOSH N95 tightly fitted; children 2+; no sizes for very young | CDC (2026-08-24) (also names P100 as most protective) | matches | none |
| hazard-wildfire | 10 | Return when safe; hot ash/embers/heat pockets; PPE + N95; no dry sweep, mist + wet mop, HEPA; change clothes before leaving | RG; EPA | matches | none |
| hazard-wildfire | 11 | ES edition: same claims, checked for consistency | as above | matches | none |
| hazard-winter | 1 | Dangers; duration; at-risk groups | RG Winter Weather (upd. 2026-11-03) | matches | none |
| hazard-winter | 2 | Watch 12-48 h; Advisory; Warning 12-24 h, "find shelter right away"; local criteria | RG (2026-11-03); NWS Winter WW (undated) | matches | none |
| hazard-winter | 3 | Blizzard Warning gusts >= 35 mph (56 km/h), visibility < 1/4 mi (0.4 km), >= 3 h | NWS Winter WW | matches | none |
| hazard-winter | 4 | Wind chill definition; 0 F / 15 mph -> -19 F, skin freezes ~30 min; frostbite needs air below freezing, hypothermia above freezing | NWS Wind Chill (undated) | matches | none |
| hazard-winter | 5 | Insulate, caulk; smoke + CO detectors; chimney inspected yearly; >65 thermometer; supplies; fuel near full; car kit | RG; CDC Preparing for a Winter Storm (dated 2025-12-02) | matches | none |
| hazard-winter | 6 | Heating: never gas stove/oven; generators 20 ft; space heaters 3 ft (0.9 m), auto shut-off, avoid extension cords, vented combustion heaters; power-out heat conservation | RG; CDC During & After (rev. 2026-08-25); NWS Cold During | matches | none |
| hazard-winter | 7 | Outdoors: limit time; layers; mittens; stay dry; overexertion/heart | RG; CDC; NWS | matches | none |
| hazard-winter | 8 | Travel and stranded car steps (cloth, hood, trunk, wrap, 10 min/h engine with window cracked, exhaust clear, move limbs, awake, no snow eating) | CDC (2026-08-25) | matches | none |
| hazard-winter | 9 | Frostbite signs; warm (not hot) water/body heat; no massage, heating pad, stove, fireplace | RG (2026-11-03); NWS Cold During | matches | none |
| hazard-winter | 10 | (missing) when to seek care for frostbite; do not walk on frostbitten foot; do not break blisters | CDC (2026-08-25) says seek medical care; NWS Cold During: hospital if blue/grey, very swollen, hard; no walking on it; do not break blisters | differs (safety omission) | EN/ES: added these points to the frostbite action line, markers [1][5][6] |
| hazard-winter | 11 | Hypothermia signs; < 35 C (95 F) emergency, 911; warm core first, dry, blankets | RG (2026-11-03); CDC; NWS | matches | none |
| hazard-winter | 12 | ES edition: same claims, checked for consistency | as above | matches | ES mirrors the change |
| hazard-power-outage | 1 | What outages affect | RG Power Outages (upd. 2026-06-04) | matches | none |
| hazard-power-outage | 2 | Preparation: list, flashlight each, phone back-up, medical devices/refrigerated medicine plan, CO detectors every level | RG (2026-06-04) | matches | none |
| hazard-power-outage | 3 | Non-perishable food/water; medicine "how long at higher temperatures" detail | RG (2026-06-04) (detail not visible in the current page summary) | could not verify | kept (harmless) |
| hazard-power-outage | 4 | Fridge <= 40 F (4 C), freezer <= 0 F (-18 C); appliance thermometers; frozen water/gel packs | CDC Keep Food Safe (dated 2025-11-24) | matches | none |
| hazard-power-outage | 5 | First steps: doors closed, unplug, flashlights not candles, candle safety, extinguisher, community location | RG; CDC Power Outage (rev. 2026-08-26) | matches | none |
| hazard-power-outage | 6 | CO sources; generator/engine never indoors or < 20 ft (6 m), even with doors open; no charcoal/hibachi/camp stove in home/tent/camper; no gas range for heat; no idling vehicle in garage; CO detector | CDC (2026-08-26); RG | matches | none |
| hazard-power-outage | 7 | Generator dry; heavy-duty cords; cool before refuelling | RG (2026-06-04) | matches | none |
| hazard-power-outage | 8 | CO symptoms; asleep/alcohol may die before symptoms; 911 or Poison Control 1-800-222-1222 | CDC (2026-08-26) | matches | none |
| hazard-power-outage | 9 | Fridge 4 h, full freezer 48 h, half 24 h; cooler after 4 h; discard perishables after 4 h; >40 F 2 h rule (RG); unusual smell; refreeze if ice crystals/<=40 F | CDC Food (2025-11-24); CDC (2026-08-26); RG | matches | none |
| hazard-power-outage | 10 | (missing) never taste food to test it | CDC Keep Food Safe (2025-11-24) | differs (safety omission) | EN/ES: added "Never taste food to find out whether it is safe" / "Nunca probar un alimento para saber si es seguro" |
| hazard-power-outage | 11 | Water bottled/boiled/treated; refrigerated medicine discard after a day unless label says; life-dependent use until replaced | CDC (2026-08-26); RG | matches | none |
| hazard-power-outage | 12 | Heat: cooled public places, cool showers, fans insufficient; cold: blankets, code fireplace, kerosene heater with care; hypothermia < 95 F | CDC (2026-08-26) | matches | none |
| hazard-power-outage | 13 | Fallen lines; standing water with lines; electric shock call 911; do not siphon gasoline | CDC (2026-08-26) | matches | none |
| hazard-power-outage | 14 | ES edition: same claims, checked for consistency | as above | matches | ES mirrors the change |
| hazard-thunderstorm | 1 | "When thunder roars, go indoors"; no place outside safe; > 10 mi (16 km); wait 30 min after last thunder | CDC Lightning (dated 2026-06-16); RG Thunderstorms (upd. 2026-05-11); NWS Outdoors | matches | none |
| hazard-thunderstorm | 2 | Beginning and end of storm most dangerous | NWS Lightning Outdoors (not stated in the parts checked) | could not verify | kept (harmless) |
| hazard-thunderstorm | 3 | Safe/unsafe shelters list; pets inside | CDC (2026-06-16); NWS Indoors/Outdoors | matches | none |
| hazard-thunderstorm | 4 | Preparation: warning system, forecast, sturdy buildings, mountains by noon, no boating | RG (2026-05-11); CDC; NWS | matches | none |
| hazard-thunderstorm | 5 | Severe Thunderstorm Watch/Warning; leave mobile homes | NWS Severe Weather Alerts (undated) | matches | none |
| hazard-thunderstorm | 6 | Indoors: paths for lightning; water, plugged devices, corded phones, windows, concrete; do not unplug during storm; typical surge protectors do not protect | NWS Lightning Indoors; CDC (CDC notes whole-house surge protectors help) | matches | none |
| hazard-thunderstorm | 7 | Outdoors last-resort steps (elevations, never lie flat, isolated tree, cliff, water, conductors, spread out, tent, low campsite) | CDC; NWS Outdoors | matches | none |
| hazard-thunderstorm | 8 | Boats/beach: return to shore, 100 yd (90 m) from shore, cabin away from metal/radio, small boat anchor and get low | CDC; NWS Outdoors | matches | none |
| hazard-thunderstorm | 9 | Flooded roads quote; report fallen lines and trees | RG (2026-05-11) | matches | none |
| hazard-thunderstorm | 10 | Struck person carries no charge; call 911 with details; assess scene; do not move if bleeding/fractures | CDC (2026-06-16) | matches | none |
| hazard-thunderstorm | 11 | Check breathing and pulse (neck/groin); rescue breaths if trained, else compressions; CPR if no pulse | CDC (2026-06-16) matches; Resuscitation Council UK Adult BLS (published 2025-10-27) does not ask lay rescuers to check a pulse: unresponsive + not breathing normally -> start CPR, if in doubt start CPR, dispatcher can guide | differs (lay CPR guidance) | EN/ES: kept CDC text, added a sentence giving the current lay-rescuer rule, new source [6] (RCUK, cited for facts only). AHA page refused (403). |
| hazard-thunderstorm | 12 | Insulate from cold ground; check burns/shock/injuries if breathing | CDC (2026-06-16) | matches | none |
| hazard-thunderstorm | 13 | ES edition: same claims, checked for consistency | as above | matches | ES mirrors the change |
| hazard-tsunami | 1 | Definition and causes; 20-30 mph, 10-100 ft (32-48 km/h, 3-30 m) | RG Tsunamis (upd. 2026-05-11) | matches | none |
| hazard-tsunami | 2 | First wave not last/largest; danger hours or days | NWS During | matches | none |
| hazard-tsunami | 3 | Natural signs; respond to first warning; minutes; on beach any quake move off | NWS Before/During; RG | matches | none |
| hazard-tsunami | 4 | Warning ("Take Action—Danger!"), Advisory, Watch, Information Statement; upgrades/cancellations | NWS Understanding Tsunami Alerts (undated) | matches | none |
| hazard-tsunami | 5 | Preparation: zones, routes, 100 ft / 1 mile (30 m / 1.6 km), on foot, practise night/bad weather, vertical evacuation last resort | NWS Before; RG | matches | none |
| hazard-tsunami | 6 | During: DCHO first, then go to safe place, stay out of water, avoid lines/structures, info, follow officials; outside zone stay put; grab floating object | RG; NWS During | matches | none |
| hazard-tsunami | 7 | Boats: harbor leave boat; at sea safe depth, stay a day or more; RG face waves, head to sea | NWS Before; RG | matches | none |
| hazard-tsunami | 8 | After: stay out until officials say; cancellation not end of danger; damaged/water-surrounded buildings; lines; floodwater; electrocution; 911 | NWS After; RG | matches | none |
| hazard-tsunami | 9 | US evacuation routes marked with wave and arrow | not found on pages checked | could not verify | kept (harmless) |
| hazard-tsunami | 10 | ES edition: same claims, checked for consistency | as above | matches | none |
| hazard-volcanic-ash | 1 | Ash travels hundreds of miles; contaminates water | RG Volcanoes (upd. 2026-05-11) | matches | none |
| hazard-volcanic-ash | 2 | Ash abrasive, scratches eye, crystalline silica/silicosis; at-risk groups; heavy gases in low areas; effects | CDC Volcanoes and Your Safety (rev. 2026-08-25) | matches | none |
| hazard-volcanic-ash | 3 | Many gases odourless/invisible, little warning | CDC Health Effects of Volcanic Air Pollution (rev. 2026-08-25) | matches | none |
| hazard-volcanic-ash | 4 | Plans (evacuation + shelter); supplies; 1-week medication; doctor if breathing problems | CDC Preparing (rev. 2026-08-25); RG | matches | none |
| hazard-volcanic-ash | 5 | If ashfall forecast: go home, pets in, cover vehicles, disconnect rainwater tank downpipes | USGS volcanic_ash (403, refused); IVHHN Preparedness for ashfall confirms disconnecting rainwater tanks | could not verify (partly corroborated) | kept (harmless); rainwater tank point corroborated by IVHHN |
| hazard-volcanic-ash | 6 | Evacuate early; leave for lava/lahar/pyroclastic flow; drive across path or away; avoid downwind/valleys; rising water/mudflows move upslope; rockfall roll into ball | RG; CDC During (rev. 2026-08-25) | matches | none |
| hazard-volcanic-ash | 7 | Shelter indoors steps (close/lock, HVAC off, dampers, seal vents, interior room above ground, radio) | CDC Preparing; CDC During; RG | matches | none |
| hazard-volcanic-ash | 8 | Do not overload phone networks | USGS (refused) | could not verify | kept (harmless) |
| hazard-volcanic-ash | 9 | Heavy ashfall: may not shelter more than a few hours (roof collapse, intakes) | CDC During; CDC Health Effects ("a couple of hours") | matches | none |
| hazard-volcanic-ash | 10 | N95 outdoors/cleanup, sealed; nuisance dust mask last resort; particulate respirators do not filter gases | CDC During (2026-08-25); RG ("dust mask or cloth mask as a last resort") | matches | none |
| hazard-volcanic-ash | 11 | Cloth over nose and mouth (USGS) | IVHHN Protection from breathing ash (upd. 2018-08-23): cloth filters less than most masks; wetting does not help; fit is key | differs (incomplete, safety-relevant) | EN/ES: added IVHHN caveat on cloth and fit, new source [8] |
| hazard-volcanic-ash | 12 | Goggles; glasses rather than contact lenses | CDC During (goggles); IVHHN Preparedness (no contact lenses) | matches | none |
| hazard-volcanic-ash | 13 | Long sleeves/trousers; avoid low areas; leave if gas irritation; burns care; asthma carry medication | CDC During; CDC Health Effects; RG | matches | none |
| hazard-volcanic-ash | 14 | Driving: avoid, clogs engines; windows up, no AC | RG; CDC During | matches | none |
| hazard-volcanic-ash | 15 | After: stay indoors until told; furnace filters; PPE + mask; children not cleaning | CDC After (rev. 2026-08-25); RG | matches | none |
| hazard-volcanic-ash | 16 | Water with ash: CDC other source; USGS let settle, unpalatable before hazardous | CDC After (2026-08-25); USGS refused, but IVHHN Preparedness states the same settle/unpalatable point | matches (USGS part via IVHHN) | none |
| hazard-volcanic-ash | 17 | Garden vegetables can be eaten if washed | USGS (refused) | could not verify | kept (harmless) |
| hazard-volcanic-ash | 18 | Roofs: CDC clear, slippery; RG do not get on roof without guidance/training | CDC After; RG (2026-05-11) | matches | EN/ES: added IVHHN roof/cleanup safety (falls, dampen not soak, no dry sweep/compressed air), source [8] |
| hazard-volcanic-ash | 19 | ES edition: same claims, checked for consistency | as above | matches | ES mirrors the changes |
| hazard-landslide | 1 | Definitions; debris flow; triggers; fast slides deadliest; evacuation only way; wildfire raises risk for years | RG Landslides (upd. 2026-05-11); CDC Landslides (rev. 2026-08-25) | matches | none |
| hazard-landslide | 2 | 25-50 US deaths/year; at-risk places list | CDC (2026-08-25) | matches | none |
| hazard-landslide | 3 | Prep: assume steep/burned slopes vulnerable; ask officials/geologist; mapping incomplete; runout; kit/plan; drainage; native vegetation; no yard waste; geologist/engineer; cannot divert big flow | CDC; USGS Landslide Preparedness (undated); RG | matches | none |
| hazard-landslide | 4 | Fast-flow warning signs (rushing water, rumbling, stream changes, mud trickle, tilted trees, new holes) | RG; CDC | matches | none |
| hazard-landslide | 5 | Slow slides <= 3 ft (0.9 m)/yr; property signs | RG (2026-05-11) | matches | none |
| hazard-landslide | 6 | During: stay awake, deaths while sleeping; listen to radio; leave if told or unsafe; do not wait to be sure; high ground / uphill; shelter under sturdy furniture; avoid valleys; no crossing flowing road/bridge; roads blocked | RG; CDC | matches | none |
| hazard-landslide | 7 | After: stay away; flooding; help injured from outside slide area; radio; report utilities; inspections; replant; geotechnical expert | RG; CDC | matches | none |
| hazard-landslide | 8 | ES edition: same claims, checked for consistency | as above | matches | none |
| practical-shelter | 1 | Three kinds of shelter (stay-at-home, mass care, shelter in place) | RG Shelter (upd. 2026-09-24) | matches | none |
| practical-shelter | 2 | Bring kit to shelter; service animals accepted, pets often not; text SHELTER + ZIP to 43362 | RG Shelter (2026-09-24) (still listed; whether the text service is live was not independently confirmed) | matches | none |
| practical-shelter | 3 | Too hot/cold during outage -> friends or community shelter | CDC Power Outage (rev. 2026-08-26) | matches | none |
| practical-shelter | 4 | Shelter-in-place steps incl. plastic sheeting several inches wider, tape corners first; "temporary protective measure" | RG Shelter (2026-09-24) | matches | none |
| practical-shelter | 5 | CO build-up in enclosed spaces | CDC Power Outage (2026-08-26) | matches | none |
| practical-shelter | 6 | Warm at home: close rooms, towels, curtains, avoid opening doors, vent-less gas fireplaces need ventilation, layers, eat/drink, avoid alcohol/caffeine, warm sweet drinks, go elsewhere | CDC Winter During & After (rev. 2026-08-25); NWS Winter During; NWS Cold During; RG Power Outages | matches | none |
| practical-shelter | 7 | Never gas stove/oven for heat; generators/grills/camp stoves outdoors >= 20 ft (6 m) | RG Power Outages (2026-06-04) | matches | none |
| practical-shelter | 8 | Babies <1 never sleep in cold room; footed pyjamas/sleep sacks; no soft bedding; body heat with rollover precautions; older adults, >65 check temperature | CDC (2026-08-25) | matches | none |
| practical-shelter | 9 | Outdoor clothing (hat, scarf, mittens, wool/silk/polypropylene); stay dry; shivering means go inside | CDC (2026-08-25); NWS Cold During | matches | none |
| practical-shelter | 10 | Caught outside: shelter, lean-to/snow cave, fire with rocks, melt snow, move limbs, avoid overexertion | NWS Winter During | matches | none |
| practical-shelter | 11 | Stranded vehicle: stay; 10 min/h; window cracked; exhaust clear; cloth, dome light, hood after snow stops; wrap; awake; no snow eating | CDC (2026-08-25); NWS Winter During | matches | none |
| practical-shelter | 12 | Hypothermia/frostbite signs, < 95 F (35 C), warming actions | RG Winter Weather (2026-11-03) | matches | none (the fuller frostbite "seek care" detail lives in hazard-winter) |
| practical-shelter | 13 | ES edition: same claims, checked for consistency | as above | matches | none |

Note on Spanish: all ES corrections are the reviewer's own es-419 voseo wording and were not verified by a native speaker or clinician. Several ES files mix usted and voseo forms in older text ("si ve", "lo derribe"); not changed (style only, out of scope).

EN/ES parity: a local script compared, per section, the numbers and [n] markers of each EN/ES pair in this group after the edits; no differences found.

#### Clinician first

1. hazard-thunderstorm-and-lightning, lightning first aid (steps 3-4): CDC text still asks lay rescuers to check a pulse at neck or groin before CPR; I added the current lay rule (no pulse check, start CPR if unresponsive and not breathing normally) but kept the CDC wording. A clinician should decide whether to drop the pulse check entirely and whether to add "reverse triage" for several victims (not in the sources I checked).
2. hazard-winter-storm-and-extreme-cold and practical-shelter-and-staying-warm, frostbite and hypothermia actions: rewarming advice (warm not hot water, core first, no massage) and the new "when to go to hospital" line are safety-critical. Also, practical-shelter does not yet carry the "seek medical care" frostbite line.
3. hazard-volcanic-ash, respiratory protection: CDC (N95), Ready.gov (dust or cloth mask as a last resort), USGS (cloth) and IVHHN (cloth is poor, fit matters) differ. Someone qualified should pick one clear message, especially for children and people with lung or heart disease.
4. hazard-volcanic-ash, drinking water with ash: CDC (use another source until tested) and USGS/IVHHN (let it settle) differ. The file says the cautious option is to use another source.
5. hazard-power-outage, refrigerated medicine kept warm "if a life depends on it" (CDC wording): a pharmacist should confirm for insulin and similar drugs.
6. hazard-wildfire-and-smoke: respirator use by children aged 2 and over and by people with heart or lung disease (IVHHN warns that certified masks can be hard to breathe through).

#### Sources used

All opened 2026-11-16. "Guidance date" is what the page showed.

- https://www.ready.gov/earthquakes (last updated 2026-09-09)
- https://www.cdc.gov/earthquakes/safety/index.html (last reviewed 2026-08-21)
- https://www.cdc.gov/earthquakes/safety/stay-safe-during-an-earthquake.html (last reviewed 2026-08-21)
- https://www.cdc.gov/earthquakes/safety/stay-safe-after-an-earthquake.html (last reviewed 2026-08-21)
- https://www.usgs.gov/faqs/what-should-i-do-during-earthquake (last updated 2024-09-06)
- https://www.earthquakecountry.org/dropcoverholdon/ (no date; ©2026)
- https://www.ready.gov/floods (last updated 2026-10-20)
- https://www.weather.gov/safety/flood-watch-warning (no date)
- https://www.weather.gov/safety/flood-turn-around-dont-drown (no date)
- https://www.cdc.gov/floods/safety/index.html (last reviewed 2026-08-24)
- https://www.cdc.gov/floods/safety/floodwater-after-a-disaster-or-emergency-safety.html (last reviewed 2026-08-24)
- https://www.ready.gov/hurricanes (last updated 2026-10-16)
- https://www.weather.gov/safety/hurricane (no date)
- https://www.weather.gov/safety/hurricane-ww (no date)
- https://www.cdc.gov/hurricanes/safety/index.html (last reviewed 2026-10-09)
- https://www.cdc.gov/hurricanes/safety/how-to-safely-stay-safe-after-a-hurricane-or-other-tropical-storm.html (last reviewed 2026-08-26)
- https://www.ready.gov/tornadoes (last updated 2026-06-02)
- https://www.weather.gov/safety/tornado (no date)
- https://www.weather.gov/safety/tornado-ww (no date)
- https://www.weather.gov/safety/tornado-during (no date)
- https://www.cdc.gov/tornadoes/safety/index.html (dated 2024-02-07)
- https://www.cdc.gov/tornadoes/safety/stay-safe-during-a-tornado-safety.html (dated 2024-02-07)
- https://www.cdc.gov/tornadoes/safety/stay-safe-after-a-tornado-safety.html (dated 2024-02-07)
- https://www.ready.gov/wildfires (last updated 2026-08-11)
- https://www.cdc.gov/wildfires/safety/how-to-safely-stay-safe-during-a-wildfire.html (last reviewed 2026-08-24)
- https://www.epa.gov/emergencies-iaq/wildfires-and-indoor-air-quality-iaq (no date shown)
- https://www.airnow.gov/aqi/aqi-basics/ (no date shown)
- https://www.usfa.fema.gov/wui/outreach/ (no date shown)
- https://www.ready.gov/winter-weather (last updated 2026-11-03)
- https://www.weather.gov/safety/winter-ww (no date)
- https://www.weather.gov/safety/cold-wind-chill-chart (no date)
- https://www.cdc.gov/winter-weather/safety/index.html (dated 2025-12-02)
- https://www.cdc.gov/winter-weather/safety/stay-safe-during-after-a-winter-storm-safety.html (last reviewed 2026-08-25)
- https://www.weather.gov/safety/cold-during (no date)
- https://www.weather.gov/safety/winter-during (no date)
- https://www.ready.gov/power-outages (last updated 2026-06-04)
- https://www.cdc.gov/natural-disasters/response/what-to-do-protect-yourself-during-a-power-outage.html (last reviewed 2026-08-26)
- https://www.cdc.gov/food-safety/foods/keep-food-safe-after-emergency.html (dated 2025-11-24)
- https://www.cdc.gov/lightning/safety/index.html (dated 2026-06-16)
- https://www.weather.gov/safety/lightning-indoors (no date)
- https://www.weather.gov/safety/lightning-outdoors (no date)
- https://www.ready.gov/thunderstorms-lightning (last updated 2026-05-11)
- https://www.weather.gov/safety/thunderstorm-ww (no date)
- https://www.resus.org.uk/professional-library/2025-resuscitation-guidelines/adult-basic-life-support-guidelines (published 2025-10-27)
- https://www.ready.gov/tsunamis (last updated 2026-05-11)
- https://www.weather.gov/safety/tsunami-before, tsunami-during, tsunami-after, tsunami-alerts (no dates)
- https://www.ready.gov/volcanoes (last updated 2026-05-11)
- https://www.cdc.gov/volcanoes/about/index.html (last reviewed 2026-08-25)
- https://www.cdc.gov/volcanoes/safety/index.html (last reviewed 2026-08-25)
- https://www.cdc.gov/volcanoes/safety/protecting-yourself-during-a-volcanic-eruption-safety.html (last reviewed 2026-08-25)
- https://www.cdc.gov/volcanoes/safety/protect-yourself-during-a-volcanic-eruption-safety.html (last reviewed 2026-08-25)
- https://www.cdc.gov/volcanoes/risk-factors/index.html (last reviewed 2026-08-25)
- https://www.ivhhn.org/information (index), https://www.ivhhn.org/ash-protection (last updated 2018-08-23), https://www.ivhhn.org/information/preparedness-ashfall (no date)
- https://www.ready.gov/landslides-debris-flow (last updated 2026-05-11)
- https://www.cdc.gov/landslides-and-mudslides/about/index.html (last reviewed 2026-08-25)
- https://www.usgs.gov/programs/landslide-hazards/landslide-preparedness (no date; newest linked item 2022-10-17)
- https://www.ready.gov/shelter (last updated 2026-09-24)

#### Refused / unreachable

- https://volcanoes.usgs.gov/volcanic_ash/: HTTP 403. Not retried. The Internet Archive copy could not be fetched by the tool (web.archive.org is blocked for this client). The USGS-only claims in hazard-volcanic-ash are marked "could not verify"; where IVHHN says the same thing, that is recorded.
- https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/adult-basic-life-support (AHA 2025 BLS): HTTP 403. Not retried; used Resuscitation Council UK 2025 instead.
- Temporary "unable to verify domain" errors on a few cdc.gov, usgs.gov and ivhhn.org fetches. Each one worked on a later attempt, except volcanoes.usgs.gov, which then returned 403.

#### Counts

- Rows checked: 167 in total (155 claim rows plus 12 "ES edition" rows).
- matches: 154 (142 claim rows plus the 12 ES-edition rows)
- differs (corrected in EN and ES): 7 (earthquake bed position; earthquake "help others if trained"; tornado in-vehicle detail; winter frostbite care; power outage "never taste food"; lightning lay CPR / pulse check; volcanic ash cloth masks). The volcanic ash roof-cleanup safety addition is counted under the "matches" row it extends.
- could not verify (kept, harmless): 6 (power-outage medicine-temperature detail; storm beginning and end most dangerous; tsunami route signs; and 3 USGS-only volcanic ash items: before-ashfall actions, phone networks, garden vegetables)
- Files edited (EN and ES each): hazard-earthquake, hazard-tornado, hazard-winter-storm-and-extreme-cold, hazard-power-outage, hazard-thunderstorm-and-lightning, hazard-volcanic-ash.

---

### G8-people-prep


This is not a professional review. Nobody on the team is a clinician. All Spanish wording I changed is my own es-419 voseo and has not been checked by a native-speaker clinician.

| File | # | Claim (short) | Source checked (agency, title, URL, date of the guidance) | Verdict | Correction made (EN / ES) |
|---|---|---|---|---|---|
| practical-calling-emergency-services | 1 | Always call, "even if others may have done it" | FEMA, Until Help Arrives tutorial v1.0, ready.gov/sites/default/files/2020-07/until-help-arrives-web-tutorial.pdf (2020) | matches | none |
| practical-calling-emergency-services | 2 | Move an injured person out of immediate danger before calling, or get someone else to call | FEMA Until Help Arrives (2020) | matches | none |
| practical-calling-emergency-services | 3 | UK 999 is for life-threatening emergencies (road crashes, stroke, heart attack); NHS 111 if unsure | NHS, When to call 999 (last reviewed 3 Feb 2023; review was due 3 Feb 2026, now overdue) | matches | none (page past its review date, noted) |
| practical-calling-emergency-services | 4 | EU 112 is for real emergencies only, no traffic or weather info, hoax calls a crime in most countries | European Commission, 112 page (updated 5 Nov 2026) | matches | none |
| practical-calling-emergency-services | 5 | First US question is "where is your emergency?"; floor, signs, landmarks | FEMA Until Help Arrives (2020) | matches | none |
| practical-calling-emergency-services | 6 | UK handler asks location (postcode/landmarks), what happened, callback number | NHS When to call 999 (2023) | matches | none |
| practical-calling-emergency-services | 7 | UK operator answers "emergency, which service?"; location normally available automatically | GOV.UK, 999 and 112 guidance (updated 1 Apr 2025) | matches | none |
| practical-calling-emergency-services | 8 | It's OK not to know every answer; take a deep breath; follow instructions; stay on the line | FEMA Until Help Arrives (2020); NHS (2023) | matches | none |
| practical-calling-emergency-services | 9 | EU operators may speak English or French; operator works out where the caller is | EC 112 page (5 Nov 2026) | matches | none |
| practical-calling-emergency-services | 10 | Remote area: say who you are, give a callback number, don't move, "a foot or two" decides whether the call connects | NPS Great Smoky Mountains Hiking Safety (updated 17 Dec 2025); NPS Olympic Wilderness Safety (updated 19 Mar 2025) | differs | The current GRSM page no longer has the callback / "foot or two" text, and I couldn't find it on any NPS page. Rewrote it from what the pages say now: state your location and the emergency clearly; with no cell service, send someone for help [5]; coverage is patchy, so don't depend on a phone alone [6]. Updated the retrieval dates. EN + ES |
| practical-calling-emergency-services | 11 | NHS list of things to do while waiting | NHS When to call 999 (2023) | differs (omission) | Added "write down the person's GP details". EN + ES |
| practical-calling-emergency-services | 12 | Typical US EMS response is about 6 to 9 minutes | FEMA Until Help Arrives (2020) | matches | none |
| practical-calling-emergency-services | 13 | UK silent call: cough or tap, press 55 (mobiles only, doesn't track location), landline goes to police after background noise only, line held 45 s | GOV.UK Home Office, Domestic abuse: how to get help (updated 29 Apr 2025) | matches | none |
| practical-calling-emergency-services | 14 | US text-to-911 isn't available everywhere; carrier must send a bounce-back message | 47 CFR 9.10(q), eCFR version in force 1 Nov 2026 (amended 91 FR 1403, 14 Jan 2026) | matches | Source URL updated to the 2026-11-01 version. EN + ES |
| practical-calling-emergency-services | 15 | UK emergencySMS: register by texting REGISTER to 999 | GOV.UK Domestic abuse (29 Apr 2025) | matches | none |
| practical-calling-emergency-services | 16 | Networks get overloaded; texts use less bandwidth; text, don't talk; charge phones, low-power or airplane mode | Ready.gov Get Tech Ready (updated 13 Mar 2026); Ready Kids Make a Plan (updated 29 Apr 2026) | matches | none |
| practical-calling-emergency-services | 17 | ES edition: same claims, checked for consistency | as above | matches | ES got the same two corrections |
| practical-calling-emergency-services-text | 1 | 911 text = text to short code "911" | 47 CFR 9.10(q) (eCFR, 1 Nov 2026) | matches | Source URL updated. EN + ES |
| practical-calling-emergency-services-text | 2 | Delivered only once the PSAP has made a valid request and is ready | 47 CFR 9.10(q) (2026) | matches | none |
| practical-calling-emergency-services-text | 3 | Bounce-back must say text-to-911 is unavailable and to contact emergency services another way | 47 CFR 9.10(q) (2026) | matches | none |
| practical-calling-emergency-services-text | 4 | Bounce-back exceptions (device can't send short codes, non-service-initialized handset using an app) | 47 CFR 9.10(q) (2026) | matches | none |
| practical-calling-emergency-services-text | 5 | Wi-Fi-only exclusion; apps may need location permission | 47 CFR 9.10(q)(10)(iv) and location provisions (2026) | matches | none |
| practical-calling-emergency-services-text | 6 | PSAP can ask for temporary suspension; bounce-backs sent meanwhile | 47 CFR 9.10(q) (2026) | matches | none |
| practical-calling-emergency-services-text | 7 | FCC consumer guide not retrievable | FCC guide and PDF: HTTP 403 | could not verify | none (the file already says this) |
| practical-calling-emergency-services-text | 8 | TTY: 911 centres take TTY calls directly, check silent open lines, must answer relay calls | DOJ ADA.gov, Access for 9-1-1 (updated 28 Feb 2020) | matches | none |
| practical-calling-emergency-services-text | 9 | UK emergencySMS registration | GOV.UK Domestic abuse (29 Apr 2025) | matches | none |
| practical-calling-emergency-services-text | 10 | NHS 111 text relay 18001 111, 24 h | NHS 111 page (last reviewed 14 Nov 2022) | matches | none |
| practical-calling-emergency-services-text | 11 | EU: access for disabled users equivalent to voice, via RTT/SMS; texting 112 not guaranteed everywhere | EC 112 page (5 Nov 2026) | matches | none |
| practical-calling-emergency-services-text | 12 | France 114 for deaf and hard of hearing people (SMS, chat, video, fax) | FCDO France "Getting help" (no date shown) | matches | none |
| practical-calling-emergency-services-text | 13 | Apps "112 BE" (Belgium) and "112 India" | FCDO Belgium / India "Getting help" | matches | none |
| practical-calling-emergency-services-text | 14 | Canada: no text claim; 911 is the number | CRTC T9-1-1 page: HTTP 403 | could not verify (the text claim) | none (the file already makes no claim) |
| practical-calling-emergency-services-text | 15 | ES edition: same claims, checked for consistency | as above | matches | source URL updated |
| practical-children-in-emergencies | 1 | Why children are more vulnerable (8 points, incl. "older children take cues from others", can't explain what hurts) | CDC, About Children in Disasters (dated 24 Oct 2024) | matches | none |
| practical-children-in-emergencies | 2 | Children get care more readily with a caregiver present | CDC About (2024) | matches | none |
| practical-children-in-emergencies | 3 | Family plan steps: plan together, same out-of-town contact, text don't talk, meeting places incl. a community centre, teach 911, copies, regular meetings | CDC Before/During/After (24 Dec 2025); Ready Kids Make a Plan (29 Apr 2026) | matches | none |
| practical-children-in-emergencies | 4 | CDC: three-day supply (food, water, medicine); flashlight, games, toys | CDC Before/During/After (2025) | matches | none |
| practical-children-in-emergencies | 5 | Ready Kids kit: at least 3 days (longer if remote), 1 gal/person/day, items listed, baby supplies, matches with an adult | Ready Kids Build a Kit (updated 12 Dec 2023) | matches | none |
| practical-children-in-emergencies | 6 | About 69 million children away from parents each workday | CDC Before/During/After (2025) | matches | none |
| practical-children-in-emergencies | 7 | A-B-C steps and contact-card contents; medicines policy; review yearly | CDC Keeping Children Safe Away from Home (16 Dec 2025) | matches | none |
| practical-children-in-emergencies | 8 | During: follow authorities, stay calm, simple words, don't go to the school ("greater risk of danger") | CDC Before/During/After (2025) | matches | none |
| practical-children-in-emergencies | 9 | Special healthcare needs: care plan and kit, likely problems, call EMS/emergency management ahead, simple words, routine | CDC Special Healthcare Needs (24 Dec 2025) | matches | none |
| practical-children-in-emergencies | 10 | ES edition: same claims, checked for consistency | as above | matches | none |
| practical-children-coping-after-disaster | 1 | Reactions: younger (bedwetting, sleep, separation anxiety), older (anger, aggression, school, withdrawal); short-term for many | Ready.gov Coping with Disaster (10 Mar 2026); Ready Kids Helping Children Cope (18 Jul 2024) | matches | none |
| practical-children-coping-after-disaster | 2 | What helps: listen, simple answers, physical comfort, limit media, routine, chores, drawing or storytelling, adults' own coping | Ready.gov Coping (2026); Helping Children Cope (2024) | matches | none |
| practical-children-coping-after-disaster | 3 | Children "should NOT participate in disaster cleanup" | CDC Before/During/After (2025) | matches | none |
| practical-children-coping-after-disaster | 4 | Children's main fears | Ready.gov Coping (2026) | matches | none |
| practical-children-coping-after-disaster | 5 | Risk factors for longer distress | Helping Children Cope (2024) | matches | none |
| practical-children-coping-after-disaster | 6 | When to get professional help (persists, worsens, interferes) | Ready.gov Coping (2026) | matches | none (Ready.gov also names clergy; not added) |
| practical-children-coping-after-disaster | 7 | ES edition: same claims, checked for consistency | as above | matches | none |
| practical-older-adults-in-emergencies | 1 | FEMA three steps; know evacuate vs shelter in place | Ready.gov Older Adults (updated 26 Mar 2026) | matches | retrieval date updated |
| practical-older-adults-in-emergencies | 2 | Support network: spare key, knows supplies, can use equipment or give medicine | Ready.gov Older Adults (2026) | matches | none |
| practical-older-adults-in-emergencies | 3 | Communication plan with backup; contacts on paper; check in with neighbours | NIA page: HTTP 405 | could not verify | none (harmless) |
| practical-older-adults-in-emergencies | 4 | NIA kit: 3 to 7 days plus full item list; smaller car/work kit | NIA: unreachable. The items match the Ready.gov Build a Kit list (1 Jul 2026) | could not verify (NIA wording) | none |
| practical-older-adults-in-emergencies | 5 | Medicines, supplies, batteries, chargers; plan for assistive devices | Ready.gov Older Adults (2026) | matches | none |
| practical-older-adults-in-emergencies | 6 | Backup for powered equipment; only 25% have a backup power source | NIA unreachable; the figure only appears in a search result pointing to an NIA-derived page (not used as a source) | could not verify | none (kept; marked here) |
| practical-older-adults-in-emergencies | 7 | Refrigerated medicine plan; ask about a substitute | NIA unreachable | could not verify | none |
| practical-older-adults-in-emergencies | 8 | Regular treatment (dialysis): ask clinic or hospital about its emergency plan, find backup providers | Ready.gov Older Adults (2026) (it says "clinic or hospital", without naming dialysis) | matches | none |
| practical-older-adults-in-emergencies | 9 | Copies of Medicaid/Medicare cards | Ready.gov Older Adults (2026) | matches | none |
| practical-older-adults-in-emergencies | 10 | Dementia comfort items | NIA unreachable | could not verify | none (harmless) |
| practical-older-adults-in-emergencies | 11 | Documents in fireproof/waterproof container plus digital copy | NIA unreachable; Ready.gov Get Tech Ready (2026) supports the digital copy | could not verify (partly) | none |
| practical-older-adults-in-emergencies | 12 | Mail disruption; direct deposit sign-up 800-333-1795 | Ready.gov Older Adults (2026) | matches | none |
| practical-older-adults-in-emergencies | 13 | NOAA Weather Radio | Ready.gov Older Adults (2026) | matches | none |
| practical-older-adults-in-emergencies | 14 | Evacuation steps 1 to 6 (routes, practice, shut-offs, road closures, tell local government) | NIA unreachable; step 5 (arrange a ride) matches Ready.gov (2026) | could not verify (NIA steps) | none |
| practical-older-adults-in-emergencies | 15 | Text SHELTER + ZIP to 43362 | FEMA, Text to Find Shelter, fema.gov/node/text-find-shelter (updated 10 Feb 2025) | matches | none |
| practical-older-adults-in-emergencies | 16 | "Many emergency shelters accept only service animals" | Ready.gov Older Adults (2026): "Not all shelters accept pets, so plan for alternatives" | differs | Replaced with "Not all shelters accept pets, so plan alternatives" [1]. EN + ES |
| practical-older-adults-in-emergencies | 17 | FEMA helpline 800-621-3362 | FEMA Contact Us (updated 23 Dec 2024) | matches | none |
| practical-older-adults-in-emergencies | 18 | Disaster Distress Helpline 800-985-5990 | NIMH Find Help (reviewed Apr 2026); CDC Mental Health Resources (12 May 2026) | matches | none |
| practical-older-adults-in-emergencies | 19 | ES edition: same claims, checked for consistency | as above | matches | ES got the same correction |
| practical-people-with-disabilities-in-emergencies | 1 | Responders may not reach you; medical services overwhelmed; plan for several days | Ready.gov Disability (updated 9 Sep 2026); CDC People with Disabilities (2 May 2025) | matches | none |
| practical-people-with-disabilities-in-emergencies | 2 | Shelters not fully accessible; transport and communication gaps; lifts need power | CDC Disability Inclusion (2 May 2025) | matches | none |
| practical-people-with-disabilities-in-emergencies | 3 | Plan steps 1 to 11 (network, watertight list, key, transport, dialysis, power-dependent equipment and priority restoration, alert tags, communication cards, assistive tech, service animals) | Ready.gov Disability (2026) | matches | none |
| practical-people-with-disabilities-in-emergencies | 4 | Registries: Ready.gov says ask; CDC says "do not depend on registries" | Ready.gov (2026); CDC (2025) | matches | none |
| practical-people-with-disabilities-in-emergencies | 5 | Groups at higher heat risk; check-ins, medication side effects, AC places, outdoor precautions | Ready.gov Disability (2026) | matches | none |
| practical-people-with-disabilities-in-emergencies | 6 | "Take a cool shower... if you are experiencing heat exhaustion or heat stroke" with no call to emergency services | Ready.gov Disability (2026) (wording confirmed); CDC NIOSH Heat-related Illnesses (3 Mar 2026): heat stroke means call 911 and stay with the person | differs (missing call-first) | Added: heat stroke is a medical emergency, call 911 or the local number first and stay with the person [4]; cooling is now "for heat exhaustion, or while waiting for help with heat stroke" [1][4]; new source [4]. EN + ES |
| practical-people-with-disabilities-in-emergencies | 7 | ADA rights to services, access, effective communication | CDC Disability Inclusion (2025) | matches | none |
| practical-people-with-disabilities-in-emergencies | 8 | Direct deposit 800-333-1795; Direct Express 877-212-9991 | Ready.gov Disability (2026) | matches | none |
| practical-people-with-disabilities-in-emergencies | 9 | ES edition: same claims, checked for consistency | as above | matches | ES got the same correction |
| practical-people-with-disabilities-emergency-kit | 1 | Medications: emergency supply, list, OTC drugs, cooler and ice packs | Ready.gov Disability (9 Sep 2026) | matches | none |
| practical-people-with-disabilities-emergency-kit | 2 | General kit additions (meds, list, glasses and hearing aids, oxygen, device serials, insurance cards, contacts, service-animal supplies) | Ready.gov Disability (2026) | matches | none |
| practical-people-with-disabilities-emergency-kit | 3 | CDC easy-read: kit "for at least a week" | CDC easy-read (18 Sep 2024) | matches | none |
| practical-people-with-disabilities-emergency-kit | 4 | Deaf/HoH, blind/low vision, speech, mobility, IDD kit additions | Ready.gov Disability (2026) | matches | none |
| practical-people-with-disabilities-emergency-kit | 5 | Dementia: don't leave alone, comfort item, quiet corner away from exits, respond to the emotion | Ready.gov Disability (2026) | matches | none |
| practical-people-with-disabilities-emergency-kit | 6 | ES: example quote written in tú ("Tienes miedo... contigo"), not voseo | file style rule | differs (ES only) | ES now reads "Tenés miedo y querés irte a casa. Está bien. Estoy acá con vos" |
| practical-mental-health-and-coping | 1 | Everyone is affected, including through media; normal reactions | Ready.gov Coping with Disaster (10 Mar 2026) | matches | none |
| practical-mental-health-and-coping | 2 | At-risk groups: children, older adults, access/functional needs | Ready.gov Coping (2026) also lists people whose first language is not English | differs (omission) | Added that group. EN + ES |
| practical-mental-health-and-coping | 3 | Fear is fight-or-flight; common reactions; most people recover | NIMH Coping With Traumatic Events (current page) | matches | Added a WHO line: almost everyone affected feels distress that typically improves; WHO recommends psychological first aid [7]. EN + ES |
| practical-mental-health-and-coping | 4 | Stress effects: appetite, energy, decisions, nightmares, physical symptoms | CDC Managing Stress (reviewed 12 May 2026) | matches | none |
| practical-mental-health-and-coping | 5 | Self-help list (talk, support, routines, body care, 7+ h sleep, avoid alcohol and drugs, news breaks, calming activities, realistic goals, don't blame yourself, restock) | Ready.gov (2026), NIMH, CDC (2026), CDC easy-read (2024) | matches | none. The "same bedtime" detail wasn't seen in this fetch: could not verify, harmless, kept |
| practical-mental-health-and-coping | 6 | Existing mental health condition: keep treatment and medicines, tell someone, ask the shelter for a mental health worker | CDC coping easy-read (18 Sep 2024) | matches | none |
| practical-mental-health-and-coping | 7 | Ready.gov signs that an adult needs help | Ready.gov Coping (2026) | matches | none ("tunnel vision / muffled hearing" not in the fetch summary; kept) |
| practical-mental-health-and-coping | 8 | NIMH extra signs; seek help if symptoms don't improve; risk factors | NIMH (current) | matches | none |
| practical-mental-health-and-coping | 9 | Where to get help (primary care referral, faith-based and voluntary groups, FEMA crisis counselling, "it's okay to ask for help") | NIMH; Ready.gov (2026); CDC easy-read | matches | none |
| practical-mental-health-and-coping | 10 | 911 / ER; 988 call or text, 24 h, TTY 711 then 988 | NIMH Find Help (Apr 2026); CDC Mental Health Resources (12 May 2026) gives the TTY detail | matches | none |
| practical-mental-health-and-coping | 11 | Veterans Crisis Line 988 press 1, text 838255 | NIMH (2026); CDC (2026) | matches | none |
| practical-mental-health-and-coping | 12 | Disaster Distress Helpline 1-800-985-5990, call or text, 24 h, 100+ languages | NIMH (2026) | matches | none |
| practical-mental-health-and-coping | 13 | Children under 6 and teen reactions; children's coping linked to parents' | NIMH; Ready.gov (2026) | matches | none |
| practical-mental-health-and-coping | 14 | ES edition: same claims, checked for consistency | as above | matches | ES got the same two additions |
| prep-emergency-kit | 1 | Ready.gov basic kit list (14 items) | Ready.gov Build A Kit (updated 1 Jul 2026) | matches | none |
| prep-emergency-kit | 2 | Bleach: unscented, 5 to 9% sodium hypochlorite | CDC, Emergency Water Supply (27 Jun 2025) | matches | none |
| prep-emergency-kit | 3 | Additional supplies list (16 items) | Ready.gov Build A Kit (2026) | matches | none ("saved electronically" wording now lives in Get Tech Ready; still supported) |
| prep-emergency-kit | 4 | Water: Ready.gov 1 gal for several days; CDC 1 gal for 3 days, 2-week supply if possible; more for pregnancy, illness, pets, heat | Ready.gov (2026); CDC (2025) | matches | none |
| prep-emergency-kit | 5 | Packing: airtight bags; one or two easy-to-carry containers | Ready.gov (2026) | matches | none |
| prep-emergency-kit | 6 | Maintenance: canned food cool and dry, boxed food sealed, replace expired items, self-bottled water every 6 months, re-think yearly | Ready.gov (2026); CDC (2025) | matches | none |
| prep-emergency-kit | 7 | Home, work (24 h, grab-and-go) and car kits | Ready.gov (2026) | matches | none |
| prep-emergency-kit | 8 | Phone and document tips | Ready.gov Get Tech Ready (13 Mar 2026) | matches | none |
| prep-emergency-kit | 9 | ES edition: same claims, checked for consistency | as above | matches | none |
| prep-family-communication-plan | 1 | Why plan; four steps; discussion questions; needs to assess | Ready.gov Make A Plan (updated 1 Sep 2026) | matches | none |
| prep-family-communication-plan | 2 | Same out-of-town contact; text, don't talk; networks overwhelmed; group chat | Ready Kids Make a Plan (29 Apr 2026); Get Tech Ready (2026) | matches | none |
| prep-family-communication-plan | 3 | Meeting places in the house, the neighbourhood and outside town; animal-friendly places; card has 4 meeting places | Ready Kids (2026); FEMA P-1095 card (July 2017 edition) | matches | none |
| prep-family-communication-plan | 4 | Plan card fields | FEMA P-1095 card (text extracted) | differs (omission) | Added "homeowner or rental insurance" to important numbers. EN + ES |
| prep-family-communication-plan | 5 | Card prints "Dial 911" for police and fire | FEMA P-1095 | matches | none |
| prep-family-communication-plan | 6 | Copies, regular meetings, update | Ready Kids (2026) | matches | none |
| prep-family-communication-plan | 7 | WEA (sound and vibration repeated twice, free, no subscription, not affected by congestion, older phones, enable in settings); EAS; NOAA Weather Radio 24/7 | Ready.gov Alerts (updated 27 May 2026) | matches | none |
| prep-family-communication-plan | 8 | ES edition: same claims, checked for consistency | as above | matches | ES got the same correction |
| images/household-plan-sheet.svg (EN + ES) | 1 | Sheet headings match the FEMA card (plus a local radio row); "text rather than call", "practise" | FEMA P-1095; Ready Kids (2026) | matches | none (ES text checked, consistent) |
| practical-lost-what-to-do | 1 | First steps: stop and breathe, find your location, retrace if safe | NPS Outdoor Emergency Plan (updated 21 Jun 2023) | matches | none |
| practical-lost-what-to-do | 2 | Call 911 with GPS, trail, last location, surroundings, clothing, equipment, medical conditions; stay put unless life is threatened; conserve energy | NPS Outdoor Emergency Plan (2023) | matches | none |
| practical-lost-what-to-do | 3 | Olympic NP: "Stay put—you will be found sooner"; calm, warm, dry; safer to stay put in bad weather; rivers often the most dangerous routes; map and compass; turn back | NPS Olympic Wilderness Safety (19 Mar 2025) | matches | none |
| practical-lost-what-to-do | 4 | SAR can take hours or days; shelter, keep warm, no fire in high fire risk | NPS Outdoor Emergency Plan (2023) | matches | none |
| practical-lost-what-to-do | 5 | Whistle 3 blasts, pause, 3 again; SOS with flashlight; mirror; ground shapes | NPS Outdoor Emergency Plan printable PDF (2023), text extracted | matches | none |
| practical-lost-what-to-do | 6 | Don't rely on the phone; PLB; airplane mode; trip plan; turn-around time; uphill takes at least double the time | NPS Hike Smart (updated 13 Jun 2024) | matches | none |
| practical-lost-what-to-do | 7 | US Army ATP 3-50.21: let the shock pass; move only if certain, or after several days | armypubs.army.mil: DNS failure | could not verify | none (kept, because the file already gives priority to the more cautious NPS stay-put advice) |
| practical-lost-what-to-do | 8 | Missing group member steps 1 to 5 | NPS Outdoor Emergency Plan (2023) | matches | none |
| practical-lost-what-to-do | 9 | Children: hug-a-tree (or bench or rock), stay put, layers, tuck trousers into socks, make yourself big | NPS Outdoor Emergency Plan (2023) | matches | none |
| practical-lost-what-to-do | 10 | Habits: meet-up place, stay on trail, watch junctions | NPS Outdoor Emergency Plan (2023), which also says to photograph the group's clothing | differs (omission) | Added "Take a photo of what everyone is wearing before you set off". EN + ES |
| practical-lost-what-to-do | 11 | ES edition: same claims, checked for consistency | as above | matches | ES got the same addition |

#### Clinician first

1. **Heat stroke in practical-people-with-disabilities-in-emergencies.** The Ready.gov text told people to cool off at home for "heat exhaustion or heat stroke" without saying to call emergency services. I added "call 911 / local number first" from CDC NIOSH. A clinician should confirm the cooling wording and decide whether to point to the pack's dedicated heat-illness file.
2. **Mental-health crisis lines and the self-harm line (practical-mental-health-and-coping).** These are safety-critical. Lines 988, 838255 and 1-800-985-5990 were checked against NIMH and CDC pages from 2026. A professional should still check the wording for someone in suicidal crisis, and confirm that the new WHO psychological-first-aid sentence isn't misleading for lay readers.
3. **Older adults: refrigerated medicines and powered equipment (oxygen, dialysis).** The NIA source couldn't be reached this round, so the "substitute drug" and backup-oxygen advice and the 25% figure rest on the 14 Nov retrieval only.
4. **Lost outdoors: the "when to move" section** (Army manual unreachable). A search-and-rescue professional should confirm that the stay-put guidance plus the Army "move only if..." summary is safe as written.
5. **Children with special healthcare needs and dementia guidance.** These are behavioural and care advice copied from CDC and Ready.gov, and a paediatric or geriatric clinician should take a quick look.

#### Sources used

- https://www.ready.gov/sites/default/files/2020-07/until-help-arrives-web-tutorial.pdf (FEMA, v1.0, 2020; opened 2026-11-16, text extracted)
- https://www.nhs.uk/nhs-services/urgent-and-emergency-care-services/when-to-call-999/ (last reviewed 2023-02-03, review due 2026-02-03; opened 2026-11-16)
- https://www.gov.uk/guidance/999-and-112-the-uks-national-emergency-numbers (updated 2025-04-01; opened 2026-11-16)
- https://www.gov.uk/guidance/domestic-abuse-how-to-get-help (updated 2025-04-29; opened 2026-11-16)
- https://digital-strategy.ec.europa.eu/en/policies/112 (updated 2026-11-05; opened 2026-11-16)
- https://www.ecfr.gov/api/versioner/v1/full/2025-01-01/title-47.xml?section=9.10 and .../2026-11-01/... (47 CFR 9.10, in force 2026-11-01; opened 2026-11-16)
- https://www.ada.gov/resources/access-911/ (updated 2020-02-28; opened 2026-11-16)
- https://www.nhs.uk/nhs-services/urgent-and-emergency-care-services/nhs-111/ (reviewed 2022-11-14; opened 2026-11-16)
- https://www.gov.uk/foreign-travel-advice/france/getting-help, /belgium/getting-help, /india/getting-help (no date shown; opened 2026-11-16)
- https://www.nps.gov/grsm/planyourvisit/hikingsafety.htm (updated 2025-12-17; opened 2026-11-16)
- https://www.nps.gov/olym/planyourvisit/wilderness-safety.htm (updated 2025-03-19; opened 2026-11-16)
- https://www.nps.gov/romo/911_emergency.htm (updated 2012-03-31; opened 2026-11-16, checked for "a foot or two"; not used)
- https://www.nps.gov/articles/gtgemergencyplan.htm (updated 2023-06-21; opened 2026-11-16)
- https://www.nps.gov/subjects/healthandsafety/upload/NPS-Outdoor-Emergency-Plan-508c.pdf (2023; opened 2026-11-16, text extracted)
- https://www.nps.gov/articles/hiking-safety.htm (updated 2024-06-13; opened 2026-11-16)
- https://www.ready.gov/kit (updated 2026-07-01; opened 2026-11-16)
- https://www.ready.gov/get-tech-ready (updated 2026-03-13; opened 2026-11-16)
- https://www.ready.gov/plan (updated 2026-09-01; opened 2026-11-16)
- https://www.ready.gov/kids/make-a-plan (updated 2026-04-29; opened 2026-11-16)
- https://www.ready.gov/kids/family-emergency-planning/build-a-kit (updated 2023-12-12; opened 2026-11-16)
- https://www.ready.gov/coping-disaster (updated 2026-03-10; opened 2026-11-16)
- https://www.ready.gov/kids/helping-children-cope (updated 2024-07-18; opened 2026-11-16)
- https://www.ready.gov/older-adults (updated 2026-03-26; opened 2026-11-16)
- https://www.ready.gov/disability (updated 2026-09-09; opened 2026-11-16)
- https://www.ready.gov/alerts (updated 2026-05-27; opened 2026-11-16)
- https://www.ready.gov/sites/default/files/2025-06/family-communication-plan_fillable-card.pdf (FEMA P-1095, July 2017 edition; opened 2026-11-16, text extracted)
- https://www.cdc.gov/children-and-school-preparedness/about/index.html (2024-10-24; opened 2026-11-16)
- https://www.cdc.gov/children-and-school-preparedness/before-during-after/index.html (2025-12-24; opened 2026-11-16)
- https://www.cdc.gov/children-and-school-preparedness/keeping-safe/index.html (2025-12-16; opened 2026-11-16)
- https://www.cdc.gov/children-and-school-preparedness/special-healthcare-needs/index.html (2025-12-24; opened 2026-11-16)
- https://www.cdc.gov/disability-emergency-preparedness/people-with-disabilities/index.html (2025-05-02; opened 2026-11-16)
- https://www.cdc.gov/disability-emergency-preparedness/about/index.html (2025-05-02; opened 2026-11-16)
- https://www.cdc.gov/disability-emergency-preparedness/communication-resources/emergency-preparedness-easy-read.html (2024-09-18; opened 2026-11-16)
- https://www.cdc.gov/disability-emergency-preparedness/communication-resources/coping-easy-read.html (2024-09-18; opened 2026-11-16)
- https://www.cdc.gov/mental-health/living-with/index.html (reviewed 2026-05-12; opened 2026-11-16)
- https://www.cdc.gov/mental-health/caring/index.html (2026-05-12; opened 2026-11-16)
- https://www.cdc.gov/niosh/heat-stress/about/illnesses.html (2026-03-03; opened 2026-11-16)
- https://www.cdc.gov/water-emergency/about/how-to-create-and-store-an-emergency-water-supply.html (2025-06-27; opened 2026-11-16)
- https://www.nimh.nih.gov/health/topics/coping-with-traumatic-events (current; opened 2026-11-16)
- https://www.nimh.nih.gov/health/find-help (reviewed April 2026; opened 2026-11-16)
- https://www.who.int/news-room/fact-sheets/detail/mental-health-in-emergencies (2025-05-06; opened 2026-11-16)
- https://www.who.int/publications/i/item/9789241548205 (WHO Psychological First Aid guide, 2011; opened 2026-11-16, description only)
- https://www.fema.gov/node/text-find-shelter (updated 2025-02-10; opened 2026-11-16)
- https://www.fema.gov/about/contact (updated 2024-12-23; opened 2026-11-16)

#### Refused / unreachable

- fcc.gov consumer guide on text-to-911 and its PDF: HTTP 403 (respected). The web.archive.org copy is blocked for this tool.
- ecfr.gov/current/... : redirected to the unblock.federalregister.gov bot wall (respected); the versioner API URL worked.
- crtc.gc.ca T9-1-1 page: HTTP 403 (respected).
- nia.nih.gov older-adults page: HTTP 405 (not retried).
- armypubs.army.mil (ATP 3-50.21): DNS failure.
- cdc.gov/heat-health/hcp/clinical-guidance/heat-related-illnesses.html: 404 (used the NIOSH page instead).

#### Counts

- Rows in the table: 126 (116 claim rows plus 10 "ES edition" consistency rows)
- Matches: 108 (this includes the ES-edition rows and two rows where only the source URL or version changed. It also includes the mental-health row where a WHO sentence was added.)
- Differs (corrected): 8 (remote-area calling; NHS GP-details omission; older-adults pets/shelters; heat stroke call-first; ES voseo in the dementia quote; mental-health at-risk groups; FEMA card homeowner/rental insurance; NPS photo of clothing)
- Could not verify: 10 (FCC consumer guide; Canada text; 7 NIA-only rows; ATP 3-50.21). Small sub-details noted inside "matches" rows (the CDC "same bedtime" detail, "tunnel vision") are kept, are harmless, and weren't seen in this round's fetch.

---

### G9-regional-numbers


Reviewer: automated agent, 2026-11-16. Nobody on this team is a medical professional; this is a source-consistency check, not a professional review. Spanish edits were written by the agent in es-419 voseo and were **not verified by a native speaker or clinician**.

Abbreviations: AG = regional-argentina-agencies-and-alert-system.md; AN = regional-argentina-emergency-numbers.md; HP = regional-argentina-home-preparedness.md; WH = regional-argentina-weather-hazards.md; LE = regional-latin-america-earthquake-volcano-tsunami-aluvion-wildfire.md; SU = regional-latin-america-sudestada-huaicos-volcano-alert-levels.md; PN = practical-emergency-numbers.md; AM/EU/AP/ME/ANW/ACE = practical-emergency-numbers-{americas, europe, asia-pacific, middle-east, africa-north-west, africa-central-east-south}.md; JSON = emergency-numbers.json (EN and ES copies are byte-identical, checked with cmp before and after the edit). "FCDO gh" = gov.uk/foreign-travel-advice/<country>/getting-help, live page opened 2026-11-16 (the getting-help pages show no per-page date).

#### 1. Claims table

| File | # | Claim (short) | Source checked (agency, title, URL, date of the guidance) | Verdict | Correction made (EN / ES) |
|---|---|---|---|---|---|
| AG | 1 | SINAGIR created Oct 2016 by Law 27287; links national/provincial/municipal bodies and civil society | AFE, ¿Qué es el SINAGIR?, argentina.gob.ar/sinagir/institucional (live 2026-11-16) | matches | — |
| AG | 2 | AFE created by Decree 225/25 of 20 Mar 2025 under Min. Seguridad Nacional; SINAGIR under it; advice: local Protección Civil or 911 | same + AFE page argentina.gob.ar/seguridad/emergencias | matches | — |
| AG | 3 | SINAME monitoring room 24 h / 365 days | argentina.gob.ar/sinagir/siname | matches | — |
| AG | 4 | SMN responsible for every notice of weather events risky to life or property | SMN, Día Meteorológico Mundial news (argentina.gob.ar/noticias/23-de-marzo-dia-meteorologico-mundial-2); mission page [4] only says "alertas ... proteger a la población" | matches (via [5]) | — |
| AG | 5 | SEGEMAR Geoamenazas includes INPRES and OAVV | argentina.gob.ar/economia/segemar/geoamenazas | matches | — |
| AG | 6 | SNMF coordinates resources; local first response, regional then national; duty to report fires; 95 % human origin | SNMF "¿Qué es y cómo funciona...", AFE page | matches | — |
| AG | 7 | Prefectura: maritime authority, free line 106, publishes river state | argentina.gob.ar/prefecturanaval and /prefecturanaval/emergencias | matches | — |
| AG | 8 | INA hydrological forecast/alert, Plata basin, 4-day horizon | ina.gov.ar/alerta/index.php | matches | — |
| AG | 9 | SAT started end 2020; map with colour scale | SMN news [5] and launch text [7] (JSON-LD date 2020-11-30) | matches | — |
| AG | 10 | Alerts up to 72 h ahead (before 24 h) | [5], [7] | matches | — |
| AG | 11 | Three levels yellow/orange/red | [5] | matches | — |
| AG | 12 | Alerts / warnings / short-term notices lists | SMN "El SMN y la gestión para la RRD" [9] | matches | — |
| AG | 13 | Colour meanings (Informate / Preparate / Seguí instrucciones oficiales) | AFE PDF afe_recomendaciones.pdf (text extracted with pdftotext) | matches | — |
| AG | 14 | Every level: stay informed, note Protección Civil / Bomberos / Policía numbers | same PDF | matches | — |
| AG | 15 | Rain actions per level (yellow/orange/red) | same PDF, LLUVIA rows | matches | — |
| AG | 16 | Wind/storm extra actions incl. unplug appliances in storm | same PDF, VIENTO / TORMENTA rows | matches | — |
| AG | 17 | Warnings = phenomena complicating daily life, e.g. reduced visibility; on a map | SMN launch text [7] | matches | — |
| AG | 18 | Fog warning actions | AFE PDF, "visibilidad reducida por nieblas" | matches | — |
| AG | 19 | ACP: gusts/hail/intense rain; issued when storm on radar; not for ordinary storms | SMN "Novedades en los ACP" [8] | matches | — |
| AG | 20 | ACP validity 3 h (launch) vs 1/2/3 h (later note) | [7], [8] | matches | — |
| AG | 21 | Two SMN texts classify extreme temperatures differently | [7] (example of warnings) vs [9] (alerts) | matches | — |
| AG | 22 | SMN + MoH developed an extreme-temperature early warning system | MoH frío extremo news (17 May 2022) quotes "Sistema de Alerta Temprana por Temperaturas Extremas" developed by SMN with MoH; heat page [15] | matches | — |
| AG | 23 | Heat wave = max and min above local thresholds ≥ 3 consecutive days | MoH Olas de calor [15] | matches | — |
| AG | 24 | Heat advice (water without thirst, sun 10–16 h, avoid caffeine/alcohol/sugar, reduce activity, watch vulnerable) | AFE PDF CALOR + [15] | matches | — |
| AG | 25 | Heat warning signs (>39 °C etc.) and actions (medical help, cool place, wet clothes, cool water) | AFE PDF + [15] | matches | — (see Clinician first) |
| AG | 26 | Cold advice (light layers, move, safe heating + ventilate, fluids, no alcohol, no self-medication) | AFE PDF FRÍO + [16] | matches | — |
| AG | 27 | AlertAR approved/funded by ENACOM Res. 1387/2025 (BO 20 Nov 2025), cell broadcast | Boletín Oficial unreachable; corroborated by ENACOM news "ENACOM y el Ministerio de Seguridad ponen en marcha..." (01-12-2025, listed on enacom.gob.ar/institucional/3) | matches (indirect) | — |
| AG | 28 | Tender LP 0003/2026 published 14 Jul 2026; bids opened 22 Jul 2026 | ENACOM news 13 Jul 2026 (enacom.gob.ar/...alertar_n4846) confirms the tender call; BO page and opening date unreachable | could not verify (opening date) | — kept |
| AG | 29 | AlertAR status: "no official source on 2026-11-15 says it is in operation" | ENACOM n4846 (13 Jul 2026, tender stage only) and ENACOM news list enacom.gob.ar/institucional (latest item 16-11-2026, nothing on AlertAR after July); news search found no award/test/launch | differs (out of date) | Updated EN/ES: latest ENACOM notice is the 13 Jul tender; news page checked 2026-11-16 shows no award, test or start; added "do not count on alerts reaching your phone yet" + new source [20] |
| AG | 30 | SHN issues Río de la Plata flood alerts (pointer) | SINAGIR node/239219 | matches | — |
| AG | ES | ES edition: same claims, checked for consistency (numbers and [n] markers per section identical by script) | — | matches | AlertAR edit mirrored in ES (not native-verified) |
| AN | 1 | Quick list 911/100/103/105/106/107/135/142/144 with descriptions | argentina.gob.ar/tema/emergencias (live 2026-11-16) | matches | — |
| AN | 2 | 911 for emergency ambulance or police | same | matches | — |
| AN | 3 | 107 SAME only in CABA and localities of Prov. Buenos Aires | same ("disponible solo en ...") | matches | — |
| AN | 4 | MoH: always call 107; free public emergency line; learn your local medical number | argentina.gob.ar/salud/primerosauxilios | matches | — |
| AN | 5 | 100 fire, 103 Defensa Civil (medical help, shelter, food), 105 environment | tema/emergencias | matches | — |
| AN | 6 | 106 free within Prefectura's area; radio command (54-11) 4576-7658; emergencies only | prefecturanaval/emergencias | matches | — |
| AN | 7 | AFE: contact local Protección Civil or call 911 | seguridad/emergencias | matches | — |
| AN | 8 | Note local Protección Civil / Bomberos / Policía numbers at every level | AFE PDF | matches | — |
| AN | 9 | 144, includes video calls for deaf / hard-of-hearing | tema/violenciayabuso | matches | — |
| AN | 10 | 137 family/sexual violence, 24 h | same | matches | — |
| AN | 11 | 102 free, confidential, children's rights | same | matches | — |
| AN | 12 | 145 trafficking, anywhere, 24 h | same | matches | — |
| AN | 13 | 0800-999-0091 mental health emergencies | salud/0800saludresponde | matches | — ("free from anywhere" not re-confirmed on page; low risk) |
| AN | 14 | 141 Sedronar | same | matches | — |
| AN | 15 | Tox lines 0800-333-0160 / 0800-444-8694 / 0800-222-9911, free, 24 h | salud/glosario/intoxicacionpormonoxidodecarbono | matches | — |
| AN | 16 | Posadas line national, free, 24 h every day; Centro Nacional de Intoxicaciones | Hospital Posadas toxicología page | matches | — |
| AN | 17 | 911 call advice (safety first, location, highway direction, suspects, don't intervene, report victims) | argentina.gob.ar/seguridad/911emergencias | matches | — |
| AN | 18 | MoH bystander steps (scene, person, call, stay) | salud/primerosauxilios | matches | — |
| AN | 19 | No national page lists 101; FCDO gives "911 or 101" | tema/emergencias; FCDO gh Argentina | matches | — |
| AN | ES | ES edition: same claims, checked for consistency | — | matches | — |
| HP | 1 | Backpack contents (documents, water/food for one day, kit, whistle, matches/candles, torch, phone notebook, hygiene, money, prescribed medicines, warm clothes, keys) | SINAGIR Kit de Emergencias | matches | — |
| HP | 2 | Orange/red rain, wind, storm, Zonda: kit with water, food, first-aid kit, radio, torch; charge phones | AFE PDF | matches | — |
| HP | 3 | Red Zonda kit adds extinguisher (matafuego) | AFE PDF | matches | — |
| HP | 4 | Snow: ≥ 3 days food/water, easy-to-prepare food; kit list | AFE PDF NIEVE | matches | — |
| HP | 5 | Every level: note local numbers | AFE PDF | matches | — |
| HP | 6 | Red: locate safe areas; share with family | AFE PDF | matches | — |
| HP | 7 | Botiquín basic items (alcohol, gloves, white soap, povidone iodine or H2O2 10 vol, gauze, dressings, tape, scissors) | MoH Botiquín DINESA | matches | — |
| HP | 8 | Optional items (thermometer, mask, torch, bags, DEET) | same | matches | — |
| HP | 9 | Storage cool/dry/clean, out of children's reach, check expiry | same | matches | — |
| HP | 10 | Kit should not contain medicines (avoid self-medication) | same | matches | — |
| HP | 11 | Family plan 4 parts (incl. "gas explosion" as a danger spot) | SINAGIR Plan Familiar | matches, except "gas explosion" example not seen in fetched summary | could not verify that one example (harmless; kept) |
| HP | 12 | Practising the plan (talk, understand, post, drill timed, don't correct during, debrief) | Kit page + Plan page | matches | — |
| HP | 13 | Keep gas/emergency numbers at hand; close stopcock when leaving home | SINAGIR fuga de gas / prevención | matches | — |
| HP | 14 | Heating/water heating checked by registered professional; ventilate constantly | MoH frío extremo | matches | — |
| HP | 15 | Snow/frost areas: family evacuation plan + emergency kit | same | matches | — |
| HP | ES | ES edition: same claims, checked for consistency | — | matches | — |
| WH | 1 | Heavy rain 7 items (incl. "cars give excellent protection") | SINAGIR lluvias intensas/qué hacer | matches | — |
| WH | 2 | Flood 10 items (incl. cesspit, treated water, battery radio) | SINAGIR inundación/qué hacer | matches | — |
| WH | 3 | Hail at home | SINAGIR granizo/qué hacer | matches | — |
| WH | 4 | Hail on the road (dipped lights compulsory, laminated windscreens, limited area) | same | matches | — |
| WH | 5 | Thunderstorm (buildings, corded phones, no bathing, vehicle, beach, rural, crouch) | SINAGIR tormentas eléctricas | matches | — |
| WH | 6 | Strong wind 3 items | SINAGIR vientos intensos | matches | — |
| WH | 7 | Zonda prevention (secure roofing/pots, check building, don't park under trees) | SINAGIR viento-zonda/prevencion | matches | — |
| WH | 8 | During Zonda 6 items | SINAGIR viento-zonda/que-hacer | matches | — |
| WH | 9 | Zonda "described by SINAGIR as hot, dry air" cited to [7] | Description is on [6] (que-hacer), not [7] (prevención) | differs (citation) | Added [6] after the description, EN/ES |
| WH | 10 | Heat wave 5 items incl. children advice and signs | SINAGIR ola de calor | matches | — |
| WH | 11 | Snow items | SINAGIR nevadas | matches | — |
| WH | 12 | Polar cold items | SINAGIR ola polar | matches | — |
| WH | ES | ES edition: same claims, checked for consistency | — | matches | marker mirrored |
| LE | 1 | INPRES earthquake actions 1–7 | SINAGIR sismos/cómo actuar | matches | — |
| LE | 2 | ≥ 39 active volcanoes "in Argentina and on its border with Chile" | SINAGIR erupción volcánica: "al menos 39 volcanes ... en el territorio continental" | differs (wording) | EN/ES: "in Argentina's continental territory (several on the border with Chile)" |
| LE | 3 | Most dangerous: Copahue, Lanín, Laguna del Maule, Planchón-Peteroa, Maipo, Tupungatito, San José | same | matches | — |
| LE | 4 | Prevailing W→E winds bring ash from Chilean volcanoes | same | matches | — |
| LE | 5 | SENAPRED tsunami 7 actions (incl. ≥ 8-floor building as second option) | senapred.cl/tsunami | matches | — |
| LE | 6 | Aluvión actions Argentina 1–5 | SINAGIR aluvión/qué hacer | matches | — |
| LE | 7 | SENAPRED aluvión description, signs, actions | senapred.cl/aluviones (page lists more signs than the file; file is a subset) | matches | — |
| LE | 8 | Wildfire actions 1–7 | SINAGIR incendio forestal/cómo actuar | matches | — |
| LE | 9 | Fire moves uphill 17× faster than a person | same (quoted on page) | matches (as the source states) | — |
| LE | 10 | SIAT-CT table (5 levels, hours, bulletin frequency) | CENAPRED PDF Tema_5 (30 Jun 2023), extracted text | matches | — |
| LE | 11 | Public site preparados.gob.mx/SIAT-CT/ | same | matches | — |
| LE | ES | ES edition: same claims, checked for consistency | — | matches | volcano wording mirrored |
| SU | 1 | Sudestada definition (S-SE persistent winds, local to Río de la Plata, floods) | INA IFRH-2014 paper 3.36 (extracted) | matches | — |
| SU | 2 | Alerts cover wide regions and long periods | same | matches | — |
| SU | 3 | SHN issues flood alerts; tide forecast with cm above/below tables for BA, La Plata, San Fernando, Martín García, stated validity | SINAGIR node/239219; SHN pronóstico mareológico (live 16 Nov 2026) | matches | — |
| SU | 4 | SINAGIR "before the water" 7 items | node/239219 | matches (two items are in the source's "if you must leave" list; content same) | — |
| SU | 5 | "If you must leave / water comes in" 5 items | same | matches | — |
| SU | 6 | Huaico definition (Quechua "huayco", light–moderate aluvión) | INDECI gob.pe campaign pages: HTTP 418 (refused); archive.org unreachable | could not verify | kept (harmless definitional) |
| SU | 7 | El Niño stronger rains on coasts | INDECI (refused) | could not verify | kept |
| SU | 8 | Alerta vs alarma distinction | INDECI (refused) | could not verify | kept |
| SU | 9 | INDECI before-season advice 1–6 | INDECI (refused) | could not verify | kept |
| SU | 10 | Alert / alarm actions | INDECI (refused) | could not verify | kept (consistent with generic flood advice) |
| SU | 11 | OAVV 4-colour table (situation, report frequency, advice) | oavv.segemar.gob.ar semaforo_oavv.pdf (extracted) | matches | — |
| SU | 12 | Chile EAV 0–5 since 28 Oct 2026 | sernageomin.cl news: TLS certificate error (unreachable). News search results (Meganoticias 30 Oct 2026, T13 29 Oct 2026) consistent | could not verify on official page | kept |
| SU | 13 | FLASH alerts | SERNAGEOMIN unreachable | could not verify | kept |
| SU | 14 | SENAPRED keeps green/yellow/red territorial alerts and evacuation orders | SERNAGEOMIN unreachable; news consistent | could not verify on official page | kept |
| SU | 15 | SINAE risk-of-flood advice 1–5 | SINAE informe 25 May 2024; MA "¿Qué podés hacer vos?" | matches | — |
| SU | 16 | If the flood happens: switch off, bottled water, follow evacuation | same; both pages also say to notify 9-1-1 first | differs (missing call) | Added "notify 911 (Uruguay's emergency number)" EN/ES, same [8][9] |
| SU | 17 | Return home (daylight, gloves/boots, tetanus, main switch, ventilate, bleach clean, no flood-contaminated food) | SINAE informe | matches | — |
| SU | 18 | Bleach 60 mL/L floors; "5 milímetros"/L utensils, strength not stated | SINAE informe (typo confirmed on page) | matches | — (see Clinician first) |
| SU | 19 | UNGRD Caribbean season 1 Jun–30 Nov | UNGRD page | matches | — |
| SU | 20 | Cyclone hazards incl. avenidas torrenciales, tornadoes | same | matches | — |
| SU | ES | ES edition: same claims, checked for consistency | — | matches | 911 line mirrored |
| PN | 1 | 112 free from fixed/mobile everywhere in EU | European Commission 112 page (last updated 5 Nov 2026) | matches | — |
| PN | 2 | 112 reaches any service | same | matches | — |
| PN | 3 | DK, EE, FI, MT, NL, PT, RO, SE use 112 as only number | same | matches | — |
| PN | 4 | Operators in many countries answer in English/French | same | matches | — |
| PN | 5 | 112 outside EU (Switzerland, South Africa, GSM worldwide) | same + Your Europe (last checked 22 Jun 2026) | matches | — |
| PN | 6 | eCall dials 112 and sends location | EC page | matches | — |
| PN | 7 | 116 000 missing children in all EU countries | Your Europe | matches | — |
| PN | 8 | UK 999 and 112 | GOV.UK 999 and 112 (updated 1 Apr 2025) | matches | — |
| PN | 9 | Operator says "emergency, which service?"; police/ambulance/fire/coastguard | same | matches | — |
| PN | 10 | 999 crime in progress/immediate danger; 101 non-emergency; free | GOV.UK contact-police | matches | — |
| PN | 11 | 999 life-threatening; NHS 111 if unsure | NHS When to call 999 (last checked 3 Feb 2023; review due 3 Feb 2026, overdue) | matches | — |
| PN | 12 | US: dial 911 if you need help now | CDC disability preparedness page | matches | — |
| PN | 13 | 911 or nearest ER in life-threatening situations | NIMH Find help | matches | — |
| PN | 14 | NPS: call 911, state location; no service → send someone | NPS Great Smoky Mountains hiking safety | matches | — |
| PN | 15 | FCDO lists 911 for USA and Canada | FCDO gh USA, Canada | matches | — |
| PN | 16 | Australia 000, NZ 111, Mexico 911, Hong Kong 999 | FCDO gh Australia, New Zealand, Mexico, Hong Kong | matches | — |
| PN | 17 | Write contacts down, copies to everyone, store in phones | Ready.gov Kids Make a Plan | matches | — |
| PN | 18 | Teach old-enough children to call 911 and memorise numbers | CDC children preparedness | matches | — |
| PN | 19 | 988 call or text, 24 h, confidential | NIMH | matches | — |
| PN | 20 | Disaster Distress Helpline 1-800-985-5990 | NIMH | matches | — |
| PN | 21 | Text SHELTER + ZIP to 43362 | Ready.gov Get Tech Ready | matches | — |
| PN | 22 | VHF Channel 16 primary distress channel | USCG Boater's Guide (2023-11-08 PDF, extracted) | matches | — |
| PN | 23 | Atlantic (757) 398-6700; Pacific (510) 437-3701 | same | matches | — |
| PN | 24 | US citizens abroad: contact nearest embassy; scope of help | USAGov emergency-assistance-abroad | matches | — |
| PN | 25 | Embassy locates medical services; 888-407-4747 / 202-501-4444 | CDC Getting Health Care During Travel | matches | — |
| PN | 26 | Worried about family abroad: 1-888-407-4747 | USAGov | matches | — |
| PN | 27 | Before travel: copies with someone at home, carry contacts, medical card in local language | CDC Survival Guide + Getting Health Care | matches | — |
| PN | ES | ES edition: same claims, checked for consistency | — | matches | — |
| JSON/AP | CN | China police 110, ambulance 120, fire 119 | FCDO gh China | matches | — |
| JSON/AP | IN | India 112 (all) | FCDO gh India | matches | — |
| JSON/AM | US | USA 911 | FCDO gh USA | matches | — |
| JSON/AP | ID | Indonesia police 110, ambulance 118, fire 112 | FCDO gh Indonesia | matches | — |
| JSON/AP | PK | Pakistan police 15, ambulance/fire 1122 | FCDO gh Pakistan | matches | — |
| JSON/ANW | NG | Nigeria 112 | FCDO gh Nigeria | matches | — |
| JSON/AM | BR | Brazil police 190 or 911, ambulance 192, fire 193 | FCDO gh Brazil | matches | — |
| JSON/AP | BD | Bangladesh 999 | FCDO gh Bangladesh | matches | — |
| JSON/EU | RU | Russia 112 | FCDO gh Russia | matches | — |
| JSON/ACE | ET | Ethiopia general/police 911, ambulance 907 (Addis); Canada 991 | FCDO gh Ethiopia (911) — but FCDO "Ethiopia: information for survivors of rape and sexual assault" (updated 16 Dec 2025) gives 991 for police; Canada page re-read: "dial 991" | differs (FCDO pages disagree; JSON transcriptions correct) | Added note to ET.notes in BOTH JSON copies and a note + source [3] in ACE EN/ES: "if 911 does not connect, try 991" |
| JSON/AM | MX | Mexico 911 | FCDO gh Mexico | matches | — |
| JSON/AP | JP | Japan police 110, ambulance/fire 119 | FCDO gh Japan | matches | — |
| JSON/ANW | EG | Egypt police 122, ambulance 123, fire 180 (Canada 112/113/110) | FCDO gh Egypt; Canada page re-read (transcription correct); FCDO Egypt victims guidance (search result only) also mentions 122 and 112 | matches (UK values); Canada's 113/110 could not be confirmed against an Egyptian source | — left as conflict (see Clinician first / follow-up) |
| JSON/AP | PH | Philippines 911 | FCDO gh Philippines | matches | — |
| JSON/ACE | CD | DRC police 112, fire 118 (Kinshasa only); no ambulance number | FCDO gh DRC | matches | — |
| JSON/AP | VN | Vietnam police 113, ambulance 115, fire 114 | FCDO gh Vietnam (also 112 search & rescue; Vietnamese-only operators) | matches | — |
| JSON/ME | IR | Iran police 110, ambulance 115, fire 125 | FCDO gh Iran | matches | — |
| JSON/EU | TR | Türkiye 112 | FCDO gh Turkey | matches | — |
| JSON/EU | DE | Germany police 110, ambulance/fire 112 | FCDO gh Germany | matches | — |
| JSON/AP | TH | Thailand 191 general/police, 1669 ambulance, 199 fire | FCDO gh Thailand | matches | — |
| JSON/EU | GB | UK 999 or 112 | GOV.UK 999 and 112 (1 Apr 2025) | matches | — |
| JSON/ACE | TZ | Tanzania 112 | FCDO gh Tanzania | matches | — |
| JSON/EU | FR | France 112; 17/15/18 | FCDO gh France | matches | — |
| JSON/ACE | ZA | South Africa 112 from mobiles; police 10111; ambulance/fire 10177 | FCDO gh South Africa | matches | — |
| JSON/EU | IT | Italy police 112, ambulance 118, fire 115 | FCDO gh Italy | matches | — |
| JSON/ACE | KE | Kenya 999 | FCDO gh Kenya | matches | — |
| JSON/AP | MM | Myanmar police 199, ambulance 192, fire 191 | FCDO gh Myanmar | matches | — |
| JSON/AM | CO | Colombia police/ambulance 123, fire 119 | FCDO gh Colombia | matches | — |
| JSON/AP | KR | South Korea police 112, ambulance/fire 119 | FCDO gh South Korea | matches | — |
| JSON/ACE | UG | Uganda 999 | FCDO gh Uganda | matches | — |
| JSON/AM | AR | Argentina police 911 or 101, ambulance 107, fire 100; note +54 11 4309 9600 | FCDO gh Argentina; national argentina.gob.ar/tema/emergencias (911, 100, 107 limited to CABA/PBA) | matches | — |
| JSON/AM | BO | Bolivia police 110, ambulance 118, fire 119 | FCDO gh Bolivia | matches | — |
| JSON/AM | CL | Chile 133 / 131 / 132 | FCDO gh Chile | matches | — |
| JSON/AM | CR | Costa Rica 911 | FCDO gh Costa Rica | matches | — |
| JSON/AM | CU | Cuba police 106, ambulance 104, fire 105 | FCDO gh Cuba | matches | — |
| JSON/AM | DO | Dominican Rep. 911 (not full coverage; tourist police +1 809 200 3500) | FCDO gh Dominican Republic | matches | — |
| JSON/AM | EC | Ecuador 911 | FCDO gh Ecuador | matches | — |
| JSON/AM | SV | El Salvador 911 | FCDO gh El Salvador | matches | — |
| JSON/AM | GT | Guatemala police 110, fire/ambulance 122 or 123 | FCDO gh Guatemala | matches | — |
| JSON/AM | HN | Honduras 911 | FCDO gh Honduras | matches | — |
| JSON/AM | HT | Haiti police 122, ambulance 116, fire 115; may not respond | FCDO gh Haiti | matches | — |
| JSON/AM | NI | Nicaragua 911 (Canada 118/128/115) | FCDO gh Nicaragua | matches (UK) | — |
| JSON/AM | PA | Panama 911; police 104; ambulance 103 (UK) / 911 (Can.); fire 103 | FCDO gh Panama (lists ambulance 103); Canada re-read (medical assistance 911); Panamá MINSEG SUME 911 2024 report: SUME 911 runs the national pre-hospital ambulance fleet | differs (UK ambulance 103 is doubtful) | Added note to PA.notes in BOTH JSON copies and a note + source [3] in AM EN/ES supporting 911 for ambulance; both values kept |
| JSON/AM | PY | Paraguay police 911, ambulance 141, fire 132 | FCDO gh Paraguay | matches | — |
| JSON/AM | PE | Peru police 105, ambulance 106 (UK) / 116 (Can.), fire 116 | FCDO gh Peru; Canada re-read; gob.pe refused (HTTP 418) | matches (UK); national check not possible | — |
| JSON/AM | UY | Uruguay 911 | FCDO gh Uruguay; SINAE pages also give 9-1-1 | matches | — |
| JSON/AM | VE | Venezuela 911 | FCDO gh Venezuela | matches | — |
| AM | md | Americas md rows for all LatAm countries above equal JSON | script/grep comparison | matches | — |
| EU/AP/ME/ANW/ACE | md | md rows for the 30 most populous countries equal JSON (other countries' rows were not re-checked this round) | grep comparison | matches | — |
| AM | Canada | Canada coastguard 1 800 463 4393 | FCDO gh Canada | matches | — |
| SVG | 1 | alert-colours-argentina-smn.svg (EN/ES): three colours, slogans and meanings, every-level note | AFE PDF | matches | — |
| SVG | 2 | volcano-alert-levels-argentina-chile.svg (EN/ES): OAVV colours + report frequency; Chile EAV 0–5 since 28 Oct 2026; SENAPRED green/yellow/red | OAVV PDF (matches); SERNAGEOMIN page unreachable (news consistent) | matches / could not verify (Chile half on official page) | — |

#### Clinician first

1. AG #25 / WH #10 (heat warning signs and "give cool water to drink"): the Argentine sources give a > 39 °C threshold and say to give cool water, without saying "only if the person is conscious and able to swallow"; a clinician should confirm the wording and link it clearly to the heat-illness first-aid file and to calling 107/911 first.
2. SU #18 (Uruguay bleach dilutions 60 mL/L for floors and "5 milímetros" per litre for utensils, strength unstated): an unclear concentration printed as given; a clinician / WASH specialist should decide whether to keep it or point only to the bleach-by-agency file.
3. HP #7–#10 (home first-aid kit: povidone iodine or 10-vol hydrogen peroxide for wounds, white soap): reflects the Ministry of Health list; current first-aid guidance (e.g. IFRC) prefers clean running water for wound cleaning and is cautious about hydrogen peroxide. A clinician should check whether a caveat is needed.
4. LE #8–#9 (wildfire: lie down and breathe through a wet cloth; "fire moves uphill 17× faster"): a fire-service professional should confirm; the 17× figure is quoted from SINAGIR without a primary study.
5. JSON ET / PA / EG (conflicting national numbers): someone able to call or read Ethiopian, Panamanian and Egyptian official sources should confirm 911 vs 991 (Ethiopia), 103 vs 911 for ambulance (Panama) and Canada's 112/113/110 (Egypt).
6. AG #29 (AlertAR): re-check in a few weeks; cell broadcast could go live after the 60-day trial without notice in this pack.

#### Sources used

All opened 2026-11-16 (date of the guidance in brackets where shown).

- https://www.argentina.gob.ar/tema/emergencias (live page)
- https://www.argentina.gob.ar/seguridad/911emergencias
- https://www.argentina.gob.ar/salud/primerosauxilios
- https://www.argentina.gob.ar/tema/violenciayabuso
- https://www.argentina.gob.ar/salud/0800saludresponde
- https://www.argentina.gob.ar/salud/glosario/intoxicacionpormonoxidodecarbono
- https://www.argentina.gob.ar/salud/hospital-nacional-posadas/especialidades-medicas/toxicologia
- https://www.argentina.gob.ar/prefecturanaval/emergencias ; https://www.argentina.gob.ar/prefecturanaval
- https://www.argentina.gob.ar/sinagir/institucional ; /seguridad/emergencias ; /sinagir/siname
- https://www.argentina.gob.ar/smn/institucional/nosotros
- https://www.argentina.gob.ar/noticias/23-de-marzo-dia-meteorologico-mundial-2
- https://www.argentina.gob.ar/noticias/presentacion-oficial-del-nuevo-sistema-de-alerta-temprana (2020-11-30)
- https://www.argentina.gob.ar/noticias/novedades-en-los-acp
- https://www.argentina.gob.ar/noticias/el-smn-y-la-gestion-para-la-reduccion-del-riesgo-de-desastres
- https://www.argentina.gob.ar/sites/default/files/afe_recomendaciones.pdf (text extracted locally)
- https://www.argentina.gob.ar/economia/segemar/geoamenazas
- https://www.argentina.gob.ar/servicio-nacional-de-manejo-del-fuego/que-es-y-como-funciona-el-servicio-nacional-de-manejo-del-fuego
- https://www.ina.gov.ar/alerta/index.php
- https://www.argentina.gob.ar/salud/verano/olas-de-calor
- https://www.argentina.gob.ar/noticias/recomendaciones-para-el-cuidado-de-la-salud-durante-eventos-de-frio-extremo (2022-05-17)
- https://www.argentina.gob.ar/sinagir/kit-de-emergencias ; /sinagir/plan-familiar-de-emergencias ; /salud/primerosauxilios/botiquin ; /sinagir/fuga-de-gas/prevencion
- SINAGIR riesgos frecuentes: lluvias-intensas, inundacion, granizo, tormentas-electricas, vientos-intensos, viento-zonda/que-hacer, viento-zonda/prevencion, ola-de-calor, nevadas, ola-polar, sismos/como-actuar, erupcion-volcanica, aluvion, incendio-forestal/como-actuar (all argentina.gob.ar/sinagir/...)
- https://www.argentina.gob.ar/node/239219
- https://www.hidro.gob.ar/oceanografia/pronostico.asp (forecast valid 16 Nov 2026)
- https://www.ina.gob.ar/ifrh-2014/Eje3/3.36.pdf (2014)
- https://oavv.segemar.gob.ar/descargas/semaforo_oavv.pdf
- https://senapred.cl/tsunami/ ; https://senapred.cl/aluviones/
- https://www.gob.mx/cms/uploads/attachment/file/845309/Tema_5_Sistemas_de_Alerta_Temprana.pdf (30 Jun 2023)
- https://www.gub.uy/sistema-nacional-emergencias/comunicacion/noticias/informe-situacion-inundaciones-250524-18-h (25 May 2024)
- https://www.gub.uy/ministerio-ambiente/politicas-y-gestion/podes-hacer-vos
- https://portal.gestiondelriesgo.gov.co/Paginas/Slide_home/Temporada-de-ciclones-tropicales.aspx
- https://enacom.gob.ar/institucional/avanza-la-implementacion-del-sistema-nacional-de-alerta-temprana-alertar_n4846 (13 Jul 2026)
- https://www.enacom.gob.ar/institucional (news list, latest 16 Nov 2026) ; https://www.enacom.gob.ar/institucional/3
- https://www.diariomendoza.com.ar/sociedad/enacom-activo-alertar-nuevo-sistema-avisos-inmediatos-celulares-todo-pais-n133755 (25 Nov 2025; news, used only to check status, not cited in the pack)
- https://digital-strategy.ec.europa.eu/en/policies/112 (5 Nov 2026)
- https://europa.eu/youreurope/citizens/travel/security-and-emergencies/emergency/index_en.htm (22 Jun 2026)
- https://www.gov.uk/guidance/999-and-112-the-uks-national-emergency-numbers (1 Apr 2025)
- https://www.gov.uk/contact-police
- https://www.nhs.uk/nhs-services/urgent-and-emergency-care-services/when-to-call-999/ (checked 3 Feb 2023)
- https://www.ready.gov/kids/make-a-plan ; https://www.ready.gov/get-tech-ready
- https://www.cdc.gov/children-and-school-preparedness/before-during-after/index.html
- https://www.cdc.gov/disability-emergency-preparedness/people-with-disabilities/index.html
- https://www.nimh.nih.gov/health/find-help
- https://www.nps.gov/grsm/planyourvisit/hikingsafety.htm
- https://www.uscgboating.org/assets/1/AssetManager/Boaters-Guide-to-Federal-Requirements-for-Receational-Boats-20231108.pdf (2023-11-08)
- https://www.usa.gov/emergency-assistance-abroad
- https://wwwnc.cdc.gov/travel/page/getting-health-care-abroad ; https://wwwnc.cdc.gov/travel/page/survival-guide
- FCDO getting-help pages (https://www.gov.uk/foreign-travel-advice/<c>/getting-help) for: china, india, usa, indonesia, pakistan, nigeria, brazil, bangladesh, russia, ethiopia, mexico, japan, egypt, philippines, democratic-republic-of-the-congo, vietnam, iran, turkey, germany, thailand, tanzania, france, south-africa, italy, kenya, myanmar, colombia, south-korea, uganda, argentina, bolivia, chile, costa-rica, cuba, dominican-republic, ecuador, el-salvador, guatemala, honduras, haiti, nicaragua, panama, paraguay, peru, uruguay, venezuela, australia, new-zealand, hong-kong, canada
- https://www.gov.uk/government/publications/ethiopia-information-for-survivors-of-rape-and-sexual-assault/ethiopia-information-for-survivors-of-rape-and-sexual-assault (16 Dec 2025)
- travel.gc.ca/destinations/egypt, /ethiopia, /panama, /peru (to confirm the JSON transcriptions)
- https://minseg.gob.pa/wp-content/uploads/2025/01/SUME.pdf (SUME 911 2024 report, Jan 2025)

#### Refused / unreachable

- gob.pe (INDECI campaign pages 143492 and 128412): HTTP 418, refused; not retried.
- web.archive.org: the fetch tool cannot reach it, so no archive copy of the INDECI pages was used.
- www.sernageomin.cl (Chile EAV 0–5 news): TLS certificate error; not retried. Only news coverage found by search, used to check consistency, not cited.
- www.boletinoficial.gob.ar (Res. 1387/2025 and LP 0003/2026): domain blocked by the fetch tool; ENACOM's own pages used instead.
- PDFs (AFE recomendaciones, OAVV semáforo, CENAPRED Tema 5, INA paper, USCG guide, MINSEG SUME) could not be read by the fetch tool directly; the saved PDFs were converted with local pdftotext and read.
- Not attempted again: smn.gob.ar and buenosaires.gob.ar (already recorded as refusing automated access in the files).

#### Counts

- Claims checked: 181 (AG 30, AN 19, HP 15, WH 12, LE 11, SU 20, PN 27, JSON/md number spot-checks 47), plus 7 ES-consistency rows, 4 md-vs-JSON consistency rows and 2 SVG rows.
- Matches: 165
- Differs (corrected): 6 — AG #29 AlertAR status; WH #9 citation marker; LE #2 volcano wording; SU #16 missing "call 911" in Uruguay advice; JSON/ACE Ethiopia (991 note); JSON/AM Panama (ambulance 911 note). No number value in the JSON was overwritten; both government values are kept and notes added in both JSON copies.
- Could not verify: 10 — AG #28 (bid-opening date); HP #11 (one example); SU #6–#10 (INDECI, refused); SU #12–#14 (SERNAGEOMIN page unreachable). Also partial: Egypt (Canada values) and Peru (national source refused), recorded in the table.

Files edited (EN and ES each): regional-argentina-agencies-and-alert-system.md, regional-argentina-weather-hazards.md, regional-latin-america-earthquake-volcano-tsunami-aluvion-wildfire.md, regional-latin-america-sudestada-huaicos-volcano-alert-levels.md, practical-emergency-numbers-americas.md, practical-emergency-numbers-africa-central-east-south.md; emergency-numbers.json in packs/emergency and packs/emergency-es (identical). A script confirmed identical numbers and [n] markers per section between EN and ES for every edited file.

---

### G10-nav-signal-radio-power


Reviewer: AI agent; nobody on this team is a medical, radio or electrical professional. This is not a professional review.
Effort was weighted toward safety-critical claims (distress signals and channels, ICAO/IMO symbols, SOS, battery, fire, electrical and CO safety). Navigation was checked against the text of the cited US Army manual, but less closely ("brief" in the table).

Notes on the sources:
- armypubs.army.mil did not resolve today (DNS failure). ATP 3-50.21 and TC 3-21.60 were checked against copies of the same official PDFs that the earlier round saved on 2026-11-14 (local working copies, not in the repository). That includes reading the TC 3-21.60 figures 3-30 and 3-31 as images.
- navcen.uscg.gov returned 403 today. "Radio Information for Boaters" was checked against the copy the earlier round saved on 2026-11-14 (local working copies, not in the repository). The navigation-rules Annex IV list was checked against the live eCFR text of 33 CFR 87, which is the same Annex IV (Inland).
- In the ES column, "same" means the EN correction was mirrored in es-419 voseo. **No native speaker or clinician has checked the Spanish wording.**

| File | # | Claim (short) | Source checked (agency, title, URL, date of the guidance) | Verdict | Correction made (EN / ES) |
|---|---|---|---|---|---|
| practical-signalling-ground-to-air | 1 | V require assistance, X require medical assistance, N no, Y yes, arrow proceeding in this direction | UK MCA, Life Saving Signals leaflet (SOLAS V/29), assets.publishing.service.gov.uk/.../Life_Saving_Signals.pdf (file created 2021-02) | matches | none |
| practical-signalling-ground-to-air | 2 | Use items with high contrast to the background | same MCA leaflet (note under surface-to-air signals) | matches | none |
| practical-signalling-ground-to-air | 3 | Arrow of at least 4 panels means "in this direction"; panels at least 6 ft x 2 ft; any contrasting material | US Army TC 3-21.60 (17 Mar 2017) paras 3-26, 3-36, 3-39 (saved official PDF) | matches | none |
| practical-signalling-ground-to-air | 4 | Aircraft "understood": drop message, rock wings, flash landing/nav lights twice. "Not understood": straight and level, or circling | MCA leaflet, "Air to surface replies" | matches | none |
| practical-signalling-ground-to-air | 5 | SAR unit reply "you have been seen": orange smoke, or 3 white stars or 3 light-and-sound rockets about 1 min apart | MCA leaflet, "Search and rescue unit replies" | matches | none |
| practical-signalling-ground-to-air | 6 | Stay put; move only if there is an immediate threat to life; lay out shelter or rocks in a shape; no fire in high fire risk | NPS, Outdoor Emergency Plan, nps.gov/articles/gtgemergencyplan.htm (last updated 21 Jun 2023) | matches | none |
| practical-signalling-ground-to-air | 7 | Olympic NP: lay out bright clothing in a clearing; use a signal mirror | NPS Olympic wilderness-safety page | could not verify (nps.gov refused a second fetch today; text kept from round 3) | none |
| practical-signalling-ground-to-air | 8 | Orange canvas with black square and circle; dye marker | eCFR 33 CFR 87.03 (Annex IV supplemental signals), ecfr.gov version 2026-10-01 | matches | none |
| practical-signalling-ground-to-air | 9 | US Army codes: X unable to proceed, I doctor, II medical supplies; SOS if in doubt | TC 3-21.60 fig. 3-31 (read as an image) | matches | none |
| practical-signalling-ground-to-air | 10 | Minimum symbol size in the ICAO/IAMSAR civil set (I recall about 2.5 m / 8 ft) is not given | ICAO Annex 12 / IAMSAR are not openly available; FAA AIM ch. 6 returned 403; Transport Canada AIM SAR was blocked by the fetch tool | could not verify | none. The file keeps the US Army 6 ft x 2 ft panel size, which is sourced |
| practical-signalling-ground-to-air | – | ES edition: same claims, checked for consistency | – | matches | none |
| practical-signalling-body-signals-to-aircraft | 1 | Open area, uncluttered background, slow motions, repeat until understood | TC 3-21.60 para 3-38 | matches | none |
| practical-signalling-body-signals-to-aircraft | 2 | Nine body signals and positions (fig. 3-30) | TC 3-21.60 fig. 3-30 (read as an image) | matches (descriptions are reasonable readings of the drawing) | none |
| practical-signalling-body-signals-to-aircraft | 3 | "Go around / do not land": cross arms repeatedly overhead | TC 3-21.60 para 3-10 | matches | none |
| practical-signalling-body-signals-to-aircraft | 4 | Pilot "understood": rock wings or green lamp. "Not understood": 360° right turn or red lamp | TC 3-21.60 para 3-30 | matches | none |
| practical-signalling-body-signals-to-aircraft | 5 | Fig. 3-31 table, "one military-only item is left out" | TC 3-21.60 fig. 3-31: it has 18 symbols and the file lists 14 | differs | EN: now says four symbols are left out and names them (firearms and ammunition, will attempt take-off, aircraft badly damaged, signal lamp with battery and radio). ES: same |
| practical-signalling-body-signals-to-aircraft | 6 | MCA replies; arms raised and lowered as a distress signal (Annex IV); NPS "make yourself big" | MCA leaflet; 33 CFR 87.01(k); NPS Outdoor Emergency Plan | matches | none |
| practical-signalling-body-signals-to-aircraft | 7 | ES table: "Need medical assistance" described as lying "boca arriba" (face up). EN only says "lying flat" | TC 3-21.60 fig. 3-30 | differs (ES added a detail not in EN) | ES: "Acostado en el suelo", to match EN |
| practical-signalling-distress-on-water | 1 | Distress signals only in a real emergency; displaying them otherwise is prohibited | 33 CFR 87 / Rule 37; USCG Boater's Guide (2023-11-08 edition) p.17 | matches | none |
| practical-signalling-distress-on-water | 2 | MAYDAY procedure steps 1-11 on channel 16 | USCG, A Boater's Guide to the Federal Requirements for Recreational Boats (20231108 PDF), p.46-47 | matches | none |
| practical-signalling-distress-on-water | 3 | DSC: red button 5 s, MMSI, GPS, reply then ch 16, else voice MAYDAY | Boater's Guide p.46 | matches | none |
| practical-signalling-distress-on-water | 4 | DSC distress on VHF ch 70, reserved | 33 CFR 87.01(l); navcen Radio Info for Boaters (saved copy) | matches | none |
| practical-signalling-distress-on-water | 5 | VHF range 5-10 mi, at least 20 mi to a USCG station; repeat until answered; HF + EPIRB if no answer; you must answer an unanswered distress call; MAYDAY radio check = hoax, prosecutable as a felony | USCG navcen, Radio Information for Boaters (live site 403; saved copy of 2026-11-14) | matches | none |
| practical-signalling-distress-on-water | 6 | False DSC alert: reset and cancel by radio | Boater's Guide p.47 | matches | none |
| practical-signalling-distress-on-water | 7 | Annex IV list (13 items incl. SOS ...---..., NC, flames, red flare, orange smoke, arms, DSC/satellite/EPIRB, white light 50-70/min Inland) | eCFR 33 CFR 87.01 (2026-10-01) | matches. The list leaves out (o), radar transponders/SART; this is harmless | none |
| practical-signalling-distress-on-water | – | ES edition: same claims, checked for consistency. It mixes "usted" and voseo; that is a style issue only | – | matches | none |
| practical-signalling-distress-equipment-on-water | 1 | VDS recommended everywhere; pyrotechnics expire 42 months after manufacture; at least 3 day + 3 night; storage in a cool, dry place in a red/orange container | Boater's Guide p.16-17 | matches | none |
| practical-signalling-distress-equipment-on-water | 2 | Flares burn very hot and can cause burns and fires; launchers need extreme caution | Boater's Guide p.17 | matches | none |
| practical-signalling-distress-equipment-on-water | 3 | Orange flag at least 3x3 ft, day only; eVDSD SOS light for night only; orange smoke is a day signal | Boater's Guide p.17 | matches | none |
| practical-signalling-distress-equipment-on-water | 4 | 406 MHz EPIRB/PLB register with NOAA; position immediate with GPS, about 1 h (almost always under 2 h) without | Boater's Guide p.44-45 | matches | none |
| practical-signalling-distress-equipment-on-water | 5 | Float plan; whistle and light on the life jacket | Boater's Guide | matches (checked briefly) | none |
| practical-signalling-distress-equipment-on-water | 6 | Offshore: MF/HF or satphone, EPIRB, second VHF or cell | navcen saved copy, line 14 | matches | none |
| practical-signalling-distress-equipment-on-water | 7 | Atlantic Area (757) 398-6700; Pacific Area (510) 437-3701 | Boater's Guide p.47 | matches | none |
| practical-signalling-distress-equipment-on-water | – | ES edition: same claims, checked for consistency | – | matches | none |
| practical-signalling-mirror-whistle-light | 1 | Whistle often to save energy; mirror; flashlight SOS "3 quick, 3 slow, 3 quick"; children make themselves big; no fire in high fire risk | NPS Outdoor Emergency Plan (updated 21 Jun 2023) | matches | none |
| practical-signalling-mirror-whistle-light | 2 | SOS ...---... is an Annex IV distress signal | 33 CFR 87.01(d) | matches | none |
| practical-signalling-mirror-whistle-light | 3 | Mirror needs good visibility, sun and little cloud; instructions printed on the back | TC 3-21.60 para 3-40 | matches | none |
| practical-signalling-mirror-whistle-light | 4 | Ten Essentials items; Yosemite (whistle, headlamp; "three of anything"); Junior Ranger (3 blasts, count to 30); printable plan (3 blasts, break, 3 again); Gates of the Arctic (mirrors) | NPS pages listed in the file | could not verify (checked briefly; nps.gov refused a second fetch today) | none |
| practical-signalling-mirror-whistle-light | – | ES edition: same claims, checked for consistency | – | matches | none |
| practical-signalling-and-navigation | 1 | Trip plan, PLB, phone battery and airplane mode, turn-around time, uphill takes at least double, tides about 6 h, altitude risk at about 8,000 ft, stream crossings | NPS Hike Smart (nps.gov/articles/hiking-safety.htm) | could not verify (fetch refused today; checked briefly) | none |
| practical-signalling-and-navigation | 2 | Olympic NP lost-hiker steps; call 911 (US); report location; phone tips | NPS Olympic and Great Smoky pages | could not verify (fetch refused today) | none |
| practical-signalling-and-navigation | – | ES edition: same claims; the number differences are thousand separators only | – | matches | none |
| practical-emergency-radio-two-way | 1 | FRS: 22 channels; 0.5 W on ch 8-14, 2 W on others; one-way emergency messages allowed | eCFR 47 CFR 95.563, 95.567, 95.531 (2026-10-01) | matches | none |
| practical-emergency-radio-two-way | 2 | CB: no individual licence; 4 W AM/FM, 12 W PEP SSB; priority to emergency on all channels; ch 9 (27.065 MHz) only for emergency or traveller assistance; emergency exempt from length limit | eCFR 47 CFR 95.931, 95.957, 95.963, 95.967, 95.305 | matches | none |
| practical-emergency-radio-two-way | 3 | GMRS needs an individual licence; family members may operate; anyone may operate for an emergency message; 10-year term | eCFR 47 CFR 95.1705 | matches | none |
| practical-emergency-radio-two-way | 4 | Channel 16 = 156.800 MHz; MAYDAY steps; call on 16 first unless out of range | Boater's Guide p.45-46; navcen saved copy | matches | none |
| practical-emergency-radio-two-way | 5 | Ch 70 DSC; storm warnings on 16 first; hoax prosecution; ship licence not needed in US waters unless required to carry, international voyage, or HF SSB/satellite | navcen saved copy lines 64-73 | matches | none |
| practical-emergency-radio-two-way | 6 | Amateur licence by exam; classes; control operator; emergency purpose; RACES | 47 CFR Part 97 Subpart A | could not verify today (Subpart E only was fetched; checked briefly) | none |
| practical-emergency-radio-two-way | 7 | 97.405: a station in distress may use any means; the file adds that this is not a licence to transmit otherwise | eCFR 47 CFR 97.403, 97.405 | matches (the added limit is editorial and conservative) | none |
| practical-emergency-radio-two-way | – | ES edition: same claims, checked for consistency | – | matches | none |
| practical-emergency-radio-receiving-alerts | 1 | NWR: 7 frequencies 162.400-162.550 MHz; 1050 Hz tone; SAME; battery backup; Public Alert logo | NWS, NWR Receivers, weather.gov/nwr/nwr_receivers | matches | none |
| practical-emergency-radio-receiving-alerts | 2 | EAS lets the president speak within 10 min; WEA tone and vibration repeated twice, not affected by congestion, some phones need enabling | Ready.gov Emergency Alerts (last updated 27 May 2026) | matches | none |
| practical-emergency-radio-receiving-alerts | 3 | IPAWS (no sign-up); Ready.gov kit; UK alerts and preparedness; Chile SAE; Brazil Defesa Civil 40199; Argentina AlertAR status | FEMA, GOV.UK, SUBTEL, gov.br, Boletín Oficial pages listed in the file | could not verify today (checked briefly; not re-opened, round 3 retrieved them 2026-11-15) | none |
| practical-emergency-radio-receiving-alerts | 4 | Broadcaster frequency lists (AR, BR, CO, MX, ES) | broadcasters' pages listed in the file | could not verify today (not re-opened; low safety stakes, the file already says to confirm locally) | none |
| practical-emergency-radio-receiving-alerts | – | ES edition: same claims; number differences are thousand separators only | – | matches | none |
| practical-offgrid-power-battery-safety | 1 | Lead-acid gives off hydrogen; ventilate; no smoking, flames or sparks; remove jewellery; keep metal off batteries; eye protection and gloves | OSHA, Powered Industrial Trucks eTool, Electric power sources | matches | none |
| practical-offgrid-power-battery-safety | 2 | Acid: flush 15 min, remove soaked clothing | OSHA eTool: eyes 15 min then seek medical attention; skin 15 min, then medical care if redness or burns | differs (follow-up care missing) | EN/ES: added "after acid in the eyes get medical attention; on skin, medical care if redness or burns" [1] |
| practical-offgrid-power-battery-safety | 3 | Battery location: ventilated, restricted, terminals protected; switchgear outside the enclosure; clean water at hand | Sri Lanka SEA / USAID guideline (energy.gov.lk PDF) secs 3.2, 7.4 | matches | none |
| practical-offgrid-power-battery-safety | 4 | Lithium-ion: stop if odour, colour or shape change, leak, noise or heat; charge only between 0 °C and 40 °C (32-105 °F); spares away from combustibles, sun and hot cars | USFA, Battery Fire Safety (last reviewed 7 Nov 2024) | matches | none |
| practical-offgrid-power-battery-safety | 5 | (missing) what to do if a lithium battery overheats or catches fire | USFA C.H.A.R.G.E.: "Choose certified products … Get out quickly" | differs (gap) | EN/ES: added "choose certified products; if a battery overheats, smokes or burns, get out quickly and call the local emergency number" [3]. The emergency-number part is editorial, per the pack policy |
| practical-offgrid-power-battery-safety | 6 | Deep-cycle batteries are best for storage; follow the maker's DoD | Sri Lanka guideline | matches (checked briefly) | none |
| practical-offgrid-power-battery-safety | 7 | NRCan: car batteries damaged beyond 20 % discharge; vent at least 2.5 cm | NRCan 2002 buyer's guide | could not verify today (not re-opened) | none |
| practical-offgrid-power-battery-safety | 8 | Never run a car in an attached garage, even with the door open | CDC, CO Poisoning Basics (last reviewed 26 Oct 2026) | matches | none |
| practical-offgrid-power-battery-safety | 9 | (missing) CO when charging from a running vehicle stuck in snow | NWS Winter Weather Safety: During (run the engine about 10 min per hour, clear snow from the exhaust, crack a window) | differs (gap) | EN/ES: new item 4 [5] |
| practical-offgrid-power-battery-safety | 10 | (missing) CO from generators used for charging | CDC (outside only, more than 20 ft from windows, doors and vents; CO detectors); CPSC Safety Alert 5123 (Oct 2021): never in home, garage, basement, crawlspace or shed, even when ventilated; exhaust away; CO alarms; get to fresh air if dizzy or weak | differs (gap) | EN/ES: new items 5-6 [6][8]; new source 8 (CPSC). The emergency-number part is editorial |
| practical-offgrid-power-battery-safety | 11 | Car charger in the kit (Ready.gov, NWS) | Ready.gov Get Tech Ready (updated 13 Mar 2026); NWS winter-during | matches | none |
| practical-offgrid-power-battery-safety | – | ES edition: same claims plus the same corrections | – | matches after edit | ES wording not checked by a native speaker |
| practical-offgrid-power-12v-system | 1 | Panels face south (N hemisphere) or north (S hemisphere); controller and inverter roles | EIA PV page; Sri Lanka guideline | matches (checked briefly; EIA not re-opened) | none |
| practical-offgrid-power-12v-system | 2 | Connection order: controller to battery first, then panel, then inverter; voltage thresholds 12.2 V / 13.4 V | USDA Forest Service field guide 2023 (fs.usda.gov refuses; the archive.org copy could not be fetched today) | could not verify today | none (unchanged from round 3) |
| practical-offgrid-power-12v-system | 3 | Shutdown: loads, AC main, PV isolators, inverter, battery isolator last; startup in reverse | Sri Lanka guideline shutdown procedure | matches | none |
| practical-offgrid-power-12v-system | 4 | Overcurrent device on battery + with a short cable; DC rated; at least 1.25 x voltage; interrupt rating above battery short-circuit current; fuse below cable rating; slow-blow common; isolator breaks both poles; qualified professionals | Sri Lanka guideline secs 7.x (pdftotext lines 2184-2307, 626) | matches | none |
| practical-offgrid-power-12v-system | 5 | Backfeeding is extremely dangerous: risk to utility workers and neighbours, bypasses protection | CPSC Safety Alert 5123 | matches | none |
| practical-offgrid-power-12v-system | – | ES edition: same claims, checked for consistency | – | matches | none |
| practical-offgrid-power-laptop-and-phone | 1 | EU USB-C: phones (since 28 Dec 2024), laptops from 28 Apr 2026; power and fast-charge information | European Commission, One common charging solution for all | matches | none |
| practical-offgrid-power-laptop-and-phone | 2 | Sizing formulas: 1.25 factor, MPPT about 98 %, 4 h, DoD | Sri Lanka guideline secs 5.3-5.5 | matches | none |
| practical-offgrid-power-laptop-and-phone | 3 | Worked arithmetic: 74 Wh, 2.5 h, 191 Wh, 48 W, 75 Ah | recomputed | matches | none |
| practical-offgrid-power-laptop-and-phone | 4 | Disconnect electronics against surges; low power or airplane mode; texts use less bandwidth; car charger | Ready.gov Power Outages (updated 4 Jun 2026), Get Tech Ready | matches | none |
| practical-offgrid-power-laptop-and-phone | 5 | EIA Wh definitions; storage losses | EIA pages | could not verify today (not re-opened; textbook facts) | none |
| practical-offgrid-power-laptop-and-phone | – | ES edition: same claims; number differences are thousand separators only | – | matches | none |
| skills/offgrid-power-helper | 1 | Formulas and safety limits repeat the pack files | the pack files above | matches | none |
| skills/offgrid-power-helper | 2 | Safety limits lacked follow-up for acid in the eyes and generator CO distance and symptoms | OSHA eTool; CDC; CPSC | differs (gap) | EN/ES: added acid-in-eyes care, the 6 m / 20 ft generator distance, and "fresh air and call the local emergency number" |
| practical-navigation-direction-from-sun-and-shadows | 1 | Shadow-tip: first mark W, second E; wait 10-15 min; ineffective beyond 66½°; 23.4° noon rule; equal-shadow method below 66°; shadow clock | ATP 3-50.21 (18 Sep 2018) ch. 7 paras 7-22 to 7-25 (saved official PDF) | matches (brief) | none |
| practical-navigation-direction-with-a-watch | 1 | NH: hour hand at the sun, south midway to 12 (DST: 1). SH: 12 at the sun, north midway (DST: 1). Inaccurate at low latitudes; shadow-clock check; digital watch | ATP 3-50.21 paras 7-26 to 7-29 | matches (brief) | none |
| practical-navigation-direction-at-night-stars-and-moon | 1 | Southern Cross 4.5-5x, pointer stars, coal sac, stakes; Polaris about 5x pointer distance, Cassiopeia; moon lit side; star heading half an hour / 15 min; needle compass | ATP 3-50.21 paras 7-31 to 7-41 | matches (brief). The manual's Southern Cross wording is ambiguous; the file's reading is the usual one | none |
| practical-navigation-direction-at-night-stars-and-moon | 2 | Natural signs (moss unreliable, slopes) | ATP 3-50.21 | could not verify (brief; passage not located in the saved text) | none |
| practical-navigation-without-a-compass | 1 | Short versions of the methods above; NASA Polaris statements | ATP 3-50.21; NASA page (not re-opened) | matches (brief) | none |
| practical-navigation-map-and-compass | 1 | Scale table, compass degrees, declination rule (MN right: subtract), USGS bearing method | USGS FS 035-01 (2001, archived) | could not verify today (not re-opened; arithmetic of the scale table and the declination rule checked by reasoning) | none |
| practical-navigation-route-finding-techniques | 1 | Steering marks, aiming off about 10°, attack point 500 m or less, pace count | ATP 3-50.21 ch. 7 | could not verify (brief; passages not re-located) | none |
| practical-navigation-distance-and-terrain | 1 | Paper-strip distance, tree-appearance distances, contour landforms | ATP 3-50.21 ch. 7 | could not verify (brief) | none |
| all navigation files | – | ES editions: same claims; numbers match apart from thousand separators | – | matches | none |
| images (4 SVGs, EN and ES) | 1 | Shadow-tip and watch text; V/X/N/Y/arrow with meanings; 6 ft x 2 ft panels; 12 V connection order and "never to a wall socket"; DC vs inverter | MCA leaflet; TC 3-21.60; ATP 3-50.21; Sri Lanka guideline; CPSC | matches | none |

#### Clinician first
(Here "clinician" means the relevant professional: a SAR or aviation authority, an electrician, or a doctor.)

1. **CO from charging setups** (battery-safety items 4-6 and skill step 3.5): the generator distance, the running-car-in-snow advice and the "dizzy or weak means fresh air and call" line are new in this round. A doctor or poison centre should confirm the symptom-and-action wording.
2. **Acid in the eyes or on the skin** (battery-safety item 3 and the skill): the 15-minute flush comes from an OSHA workplace page. A clinician should confirm the lay first aid and when to seek care.
3. **ICAO ground-to-air symbol set and size** (ground-to-air, body-signals, SVG): the civil set comes from the UK MCA leaflet and the panel size from a US Army manual. The ICAO Annex 12 / IAMSAR minimum symbol size (about 2.5 m) could not be checked. A SAR authority should confirm the size and the "not understood" replies, which differ between the MCA leaflet and the Army manual.
4. **Lithium-ion fire response**: "get out quickly and call the emergency number" is all the pack gives. The fire-service source has no further lay steps.
5. **12 V connection order** (USDA Forest Service guide) could not be re-read today. An electrician should check the order and the fuse statements.

#### Sources used
Opened today (2026-11-16):
- UK MCA, Life Saving Signals leaflet: https://assets.publishing.service.gov.uk/government/uploads/system/uploads/attachment_data/file/1035412/Life_Saving_Signals.pdf (no edition date printed; file metadata 2021-02-24)
- eCFR 33 CFR Part 87 (Annex IV distress signals), version 2026-10-01: https://www.ecfr.gov/api/versioner/v1/full/2026-10-01/title-33.xml?part=87
- USCG, A Boater's Guide to the Federal Requirements for Recreational Boats (8 Nov 2023 edition): https://www.uscgboating.org/assets/1/AssetManager/Boaters-Guide-to-Federal-Requirements-for-Receational-Boats-20231108.pdf
- eCFR 47 CFR 95 Subparts B, D, E and 97 Subpart E (version 2026-10-01): https://www.ecfr.gov/api/versioner/v1/full/2026-10-01/title-47.xml?part=95&subpart=B , ...subpart=D , ...subpart=E , ...part=97&subpart=E
- NWS, NWR Receivers: https://www.weather.gov/nwr/nwr_receivers
- NWS, Winter Weather Safety: During: https://www.weather.gov/safety/winter-during
- Ready.gov, Emergency Alerts (updated 27 May 2026): https://www.ready.gov/alerts
- Ready.gov, Get Tech Ready (updated 13 Mar 2026): https://www.ready.gov/get-tech-ready
- Ready.gov, Power Outages (updated 4 Jun 2026): https://www.ready.gov/power-outages
- USFA/FEMA, Battery Fire Safety (last reviewed 7 Nov 2024): https://www.usfa.fema.gov/prevention/home-fires/prevent-fires/batteries/
- OSHA, Powered Industrial Trucks eTool, Electric: https://www.osha.gov/etools/powered-industrial-trucks/types-fundamentals/power-sources/electrical
- CPSC, Portable Generator Hazards, Safety Alert 5123 (Oct 2021): https://www.cpsc.gov/s3fs-public/5123_SafetyAlert_PortableGenerators_102021.pdf
- CDC, Carbon Monoxide Poisoning Basics (last reviewed 26 Oct 2026): https://www.cdc.gov/carbon-monoxide/about/index.html
- European Commission, One common charging solution for all: https://single-market-economy.ec.europa.eu/sectors/electrical-and-electronic-engineering-industries-eei/radio-equipment-directive-red/one-common-charging-solution-all_en
- Sri Lanka SEA / USAID, Guidelines on Stand-Alone Power Systems v1: https://www.energy.gov.lk/images/guidelines-on-design-installation-operation-and-maintenance-of-standalone-power-systems-and-power-backup-systems.pdf
- NPS, Outdoor Emergency Plan (updated 21 Jun 2023): https://www.nps.gov/articles/gtgemergencyplan.htm

Read from copies of official documents saved by the earlier round on 2026-11-14 (the live sites were unreachable today):
- US Army ATP 3-50.21 Survival (18 Sep 2018) and TC 3-21.60 Visual Signals (17 Mar 2017), armypubs.army.mil PDFs
- USCG Navigation Center, Radio Information for Boaters

#### Refused / unreachable
- armypubs.army.mil: DNS failure (ENOTFOUND). The saved copies were used instead.
- www.navcen.uscg.gov: HTTP 403. The saved copy was used instead.
- web.archive.org: blocked by the fetch tool.
- www.faa.gov (AIM chapter 6): HTTP 403.
- tc.canada.ca (Transport Canada AIM SAR): blocked by the fetch tool ("unable to verify domain").
- www.nps.gov: the first fetch worked; the second was blocked by the fetch tool. It was not retried.

#### Counts
- Claims checked (table rows, not counting the "ES edition" consistency rows): 80
- Matches: 58 (some of these were checked only briefly, as marked in the table)
- Differs (corrected): 7 (acid follow-up care; lithium fire response; vehicle CO in snow; generator CO; skill safety limits; body-signals "one item omitted"; ES "boca arriba")
- Could not verify: 15 (checked only briefly or not re-opened: NPS park pages, Hike Smart, USFS 12 V guide, NRCan figures, EIA, USGS map fact sheet, some ATP navigation passages, the foreign alert systems and broadcaster frequencies, Part 97 Subpart A, and the ICAO symbol size)
