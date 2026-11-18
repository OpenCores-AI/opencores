# Emergency and survival pack

**Read `DISCLAIMER.md` first.** Public information compiled from cited official sources; it has not been reviewed by a doctor, electrician, engineer or any other licensed professional and is not medical, electrical, legal or professional advice. Verify it locally and use it at your own risk.

Offline reference for emergencies: preparedness, safe water, sanitation, first aid, natural and man-made hazards, signalling and navigation, off-grid power, emergency radio, emergency numbers worldwide, and content for Argentina and Latin America. Version 0.3.0, English, 104 topic files and 1 skill. A partial Spanish (es-419) edition is in `packs/emergency-es/`.

## What it is

- Short, procedural summaries written for OpenCores from official public pages: US federal agencies (Ready.gov / FEMA, CDC, NIH / MedlinePlus, EPA, FDA, NOAA / National Weather Service, USGS, National Park Service, US Coast Guard, OSHA, CPSC, EIA, US Army manuals approved for public release, the Code of Federal Regulations), UK government and NHS pages (Open Government Licence), New Zealand's Wellington Region Emergency Management Office (CC BY 4.0), the European Commission, a USAID/Sri Lanka Sustainable Energy Authority off-grid power guideline, and Latin American government sites (argentina.gob.ar under CC BY 4.0; Chilean, Brazilian, Mexican and other sites for facts only).
- Every file ends with a `## Sources` list (title, agency, URL, retrieval date, licence note) and uses markers like `[1]` to tie each instruction to its source.
- Where official sources give different figures, the file shows each figure, says who gives it, and says which is more cautious.
- Every content file starts, under its scope line, with the pack disclaimer (see `DISCLAIMER.md`); off-grid power files add an electrical warning. Medical files then add: "This is general first-aid information from the cited public sources. It does not replace emergency services or a medical professional. If you can reach emergency services, call them first."

## What it is not

- It contains no medication doses, with one exception: the stroke and heart attack file quotes the NHS (UK) line on taking aspirin while waiting for help, with its figure, as the NHS and Resuscitation Council UK give it to the public. Round 3 removed the potassium iodide dose table and other doses; follow official instructions and the product label.
- It is not medical advice, a first-aid course, or a replacement for emergency services. If you can reach emergency services, call them first.
- It is not official. The agencies cited did not review or endorse this text.
- It is not complete. Points that could not be sourced from a page we could download were left out, and each file says what is missing. Known gaps include: national radio frequencies for the UK, Peru, Uruguay, Chile and most of Latin America; household preparedness advice from Ecuador, Bolivia, Paraguay and Central America; a land-based fuse and cable-size table. See `VERIFICATION.md`.

## Country-specific content: read this

- Emergency numbers differ by country. `practical-emergency-numbers*.md` and `emergency-numbers.json` list numbers for 235 countries and territories from UK government travel advice (Canadian figures appear only as cited facts for comparison); Argentina has its own detailed file. Confirm local numbers and write them down now.
- Many first-aid and hazard files come from US sources: 911, US alert names, Fahrenheit and US units. Metric values come first; "about" marks a conversion added by the authors. Medicine and disinfectant amounts are never converted.
- Regional files (`regional-*`) say which country each instruction comes from. Advice, agencies and products (for example bleach strength) differ by country.
- Radio rules (channels, power, licences) in the radio files are US rules unless stated; check your national regulator.

## Files

- `prep-*`: kit, family communication plan, water and food storage.
- `water-*`: making water safe; bleach amounts by agency.
- `first-aid-*`: bleeding, CPR (adults, children, infants), choking (adults, children, infants), burns, fractures, shock, wounds, seizures, stroke and heart attack, heat illness, hypothermia, poisoning, anaphylaxis, dehydration and oral rehydration (including a home-made solution), carbon monoxide.
- `hazard-*`: earthquake, flood, hurricane, tornado, wildfire and smoke, extreme heat, winter storm, power outage, thunderstorm, tsunami, volcanic ash, landslide, chemical, nuclear or radiological emergency (potassium iodide: what it is for; no doses), pandemic.
- `practical-*`: sanitation and toilets without water, food after an outage and cooking temperatures, signalling and ground-to-air symbols, navigation without a compass, what to do when lost, calling and texting emergency services, emergency numbers by region, off-grid power (12 V basics, battery safety, keeping a phone and laptop running), emergency radio (receiving alerts; two-way radio), shelter and warmth, generators and stoves, children, older adults, people with disabilities, pets, mental health.
- `regional-*`: Argentina (emergency numbers, agencies and SMN alerts, weather hazards, gas heaters and carbon monoxide, home preparedness); Argentina, Chile and Mexico (earthquakes, volcanoes, tsunami, aluviones, wildfires, cyclone alerts); Río de la Plata sudestada, huaicos in Peru, volcano alert levels in Argentina and Chile, Uruguay flood advice, Colombia cyclone season; Latin America health topics (dengue, Zika and chikungunya, hantavirus, leptospirosis, Chagas, cholera, safe water after floods, snake, scorpion and spider bites).
- `skills/offgrid-power-helper.md`: a skill that sizes a small battery and solar setup step by step using the pack's formulas and always repeats its safety limits.
- `images/`: 10 SVG diagrams drawn for this pack (12 V system with connection order, DC versus inverter charging, twin-bucket toilet and latrine distances, volcano alert levels, tippy tap, shadow-stick and watch methods, ground-to-air symbols, water disinfection steps, household plan sheet, Argentina SMN alert colours). Credits in `images/CREDITS.md`.
- `emergency-numbers.json`: ISO country code to police, ambulance, fire, general number and source. `emergency-radio.json`: ISO code to alert system, national broadcasters' frequencies where the broadcaster publishes them (AR, BR, CO, ES, MX), weather radio, licence-free radio and regulator, officially sourced entries only. Neither is listed in `pack.json` "files".
- `pack.json`: metadata, list of files and of every source URL. `DISCLAIMER.md`: the full disclaimer. `CHANGES-round3.md`: every file changed in round 3 (for synchronising the Spanish edition). `VERIFICATION.md`: how everything was checked, what is missing, and what a human expert must review (excluded from the pack's content).

## How it was made

1. Source pages were downloaded as raw text (not summaries) from the official sites on 2026-11-14 and 2026-11-15.
2. Each statement, figure, time, temperature and step was taken from those pages and rewritten in plain language.
3. Second pass: every source was downloaded again on 2026-11-15. 1,928 recorded figures were confirmed by finding their verbatim quote on the re-fetched page and the figure in the pack file; every other number in the pack was scanned against its cited sources. No wrong figure was found. Details in `VERIFICATION.md`.
4. Round 3 (2026-11-15): 180 new quote records were confirmed on two separate downloads; see "Round 3" in `VERIFICATION.md`.
5. The text was written and checked by AI agents. It has not yet been reviewed by a medical, electrical or emergency-management professional. `VERIFICATION.md` lists what such a reviewer must look at first, including choking and infant CPR, the bite and sting files, the off-grid connection order and fuse rules, and the remaining Government of Canada facts.

## Reporting an error

If something here is wrong, unclear or out of date, report it to the OpenCores maintainers through the project's issue tracker or feedback channel. Include the file name, the section heading, the sentence, and if you can, the official page that shows the correct information. Corrections to safety-critical figures are treated as urgent.

## Licence

Text written for OpenCores from official public sources. US federal sources are public domain. UK sources: contains public sector information licensed under the Open Government Licence v3.0. EU sources: © European Union, reused under the Commission's reuse policy (CC BY 4.0). argentina.gob.ar sources: Creative Commons Atribución 4.0 Internacional. WREMO (New Zealand): CC BY 4.0. Government of Canada pages allow non-commercial reproduction only, so they are used only for short cited facts or as further reading. gov.br states CC BY-ND 3.0 (facts only). Other sites without a stated reuse licence are cited for facts only. See each file's Sources.
