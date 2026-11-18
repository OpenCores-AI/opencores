# Verification record: Emergency and survival pack

Retrieval date for every source: 2026-11-14. Pages were downloaded as raw HTML/PDF text with a generic User-Agent (no summarising fetch tool was used for any content), so there are no "single read" figures.

Round 1 totals (version 0.1.0): 52 content files, 53901 words, 181 distinct source URLs. Round 2 totals (version 0.2.0) and the round-2 record are in the section "Round 2 (version 0.2.0)" at the end of this file; read that section first.

## Per-file record

| File | Sources fetched | Points dropped for lack of a fetchable source (or cut) | Sources that failed to load | Disagreements between sources |
|---|---|---|---|---|
| first-aid-allergic-reaction-anaphylaxis.md | 5 | NIAID food allergy pages (405 human verification)<br>Any epinephrine dose (CDC provider table gives mg/kg doses; deliberately omitted)<br>Antihistamine guidance beyond what MedlinePlus states | url: https://www.niaid.nih.gov/diseases-conditions/food-allergy; reason: 405 human verification<br>url: https://newsinhealth.nih.gov/2017/03/food-allergy; reason: 403 | none |
| first-aid-burns.md | 3 | Electrical and sunburn first aid: not in fetched sources<br>Size thresholds for when a burn needs hospital care: not in fetched sources<br>NIGMS burns fact sheet: current URL not found | url: https://www.nigms.nih.gov/education/fact-sheets/Pages/burns.aspx; reason: 404<br>url: https://newsinhealth.nih.gov/node/1266; reason: 403<br>url: https://www.cdc.gov/masstrauma/factsheets/public/burns.pdf; reason: 404 | MedlinePlus says antibiotic creams can prevent or treat burn infections (treatment); CERT first-aid manual says do not apply ointments. Stated in the file.<br>CERT limits cool-water immersion to 'not more than one minute' (hypothermia concern in mass-casualty setting); this is shorter than many civilian first-aid guides and should be reviewed by an expert. |
| first-aid-carbon-monoxide-poisoning.md | 7 | What to do when a CO alarm sounds beyond "get to fresh air, call 911"<br>CO ppm thresholds for symptoms | url: https://www.cdc.gov/carbon-monoxide/prevention/index.html; reason: 404 | Generator distance wording: CDC "more than 20 feet"; CPSC "at least 20 feet". Both stated. |
| first-aid-cpr.md | 4 | Infant CPR: no fetched government source gives a method; left out<br>Child hand position and breath ratio: not given by the source; left out<br>CDC hands-only CPR page: could not be found (404s) | url: https://www.nhlbi.nih.gov/health/cardiac-arrest/treatment; reason: page is script-rendered; fetcher got 11 words<br>url: https://www.cdc.gov/heart-disease/php/cardiac-arrest/index.html; reason: 404<br>url: https://armypubs.army.mil/epubs/DR_pubs/DR_a/ARN46159-ATP_4-02.11-000-WEB-1.pdf; reason: 406 to fetcher; WebFetch failed (file over size limit)<br>url: https://www.marines.mil/Portals/1/Publications/MCRP%203-02G%20.pdf; reason: 403 | none |
| first-aid-dehydration-and-oral-rehydration.md | 8 | Home-made ORS recipe: no US-government page fetched gives one (CDC cholera rehydration page 404; NIDDK links to a non-government PDF). File says so explicitly.<br>How much ORS to drink per kg/age | url: https://www.cdc.gov/cholera/treatment/rehydration-therapy.html; reason: 404<br>url: https://www.cdc.gov/disasters/disease/diarrheaguidelines.html; reason: 404 | Sports drinks/juice: CDC cholera page says avoid high-sugar drinks incl. sports drinks; NIDDK and MedlinePlus list sports drinks (and NIDDK fruit juices) as acceptable; CDC Yellow Book says any liquid in mild cases but overly sweet drinks can cause diarrhea. All stated. |
| first-aid-fractures-and-sprains.md | 4 | Checking circulation/sensation beyond a splint, slings, spinal injury handling: not in fetched sources | url: https://www.niams.nih.gov/health-topics/sprains-and-strains/diagnosis-treatment-and-steps-to-take; reason: 404 (sprains topic now redirects to sports injuries)<br>url: https://armypubs.army.mil/epubs/DR_pubs/DR_a/ARN46159-ATP_4-02.11-000-WEB-1.pdf; reason: 406 to fetcher; WebFetch failed (file over size limit)<br>url: https://www.marines.mil/Portals/1/Publications/MCRP%203-02G%20.pdf; reason: 403 | none |
| first-aid-heat-illness.md | 5 | CDC "Warning signs and symptoms of heat-related illness" page (404 at guessed URL; NIOSH + NWS used instead) | url: https://www.cdc.gov/heat-health/signs-symptoms/index.html; reason: 404 | Fan threshold: NWS says use a fan only if heat index is below the high 90s F; CDC says fans only if indoor temperature is below 90 F. Both stated in file.<br>Heat stroke threshold: NWS lists body temperature above 103 F as a sign; NIOSH/MedlinePlus describe rise to 106 F. Both stated.<br>Fluids: NWS says do NOT give fluids in heat stroke; NIOSH heat-stroke steps do not mention fluids (NIOSH gives fluids only for heat exhaustion). File follows NWS for heat stroke. |
| first-aid-hypothermia-and-frostbite.md | 5 | NPS hypothermia article (404)<br>NWS separate frostbite/hypothermia pages (404; cold-during page used) | url: https://www.weather.gov/safety/cold-frostbite; reason: 404<br>url: https://www.weather.gov/safety/cold-hypothermia; reason: 404<br>url: https://www.nps.gov/articles/hypothermia.htm; reason: 404 | Temperature at which hypothermia can occur: CDC says above 40 F when wet/chilled; NWS says as warm as 60 F. Both stated.<br>Electric blanket: CDC recommends it for warming the body core in hypothermia but says not to use it on frostbite. Stated in file. |
| first-aid-poisoning.md | 6 | HRSA Poison Help page content (403)<br>Syrup of ipecac advice from the EPA page deliberately not recommended (mentioned only as a source note) | url: https://www.hrsa.gov/poison-help; reason: 403<br>url: https://www.cpsc.gov/safety-education/safety-guides/home/poison-prevention; reason: 404 | EPA page still advises keeping syrup of ipecac; no other fetched source mentions it. File notes this and does not recommend it. |
| first-aid-seizures.md | 2 | Febrile seizures in children, rescue medicines: not in fetched sources<br>The section 'if you cannot reach emergency services' only repeats the CDC safety steps; the sources give no guidance for prolonged seizures without medical help | none | none |
| first-aid-severe-bleeding.md | 4 | Wound packing, pressure points and elevation: not in the fetched sources<br>How long a tourniquet may stay on: not given by the sources | url: https://community.fema.gov/until-help-arrives; reason: connection failed (000)<br>url: https://www.ready.gov/until-help-arrives; reason: 404<br>url: https://armypubs.army.mil/epubs/DR_pubs/DR_a/ARN46159-ATP_4-02.11-000-WEB-1.pdf; reason: 406 to fetcher; WebFetch failed (file over size limit)<br>url: https://www.marines.mil/Portals/1/Publications/MCRP%203-02G%20.pdf; reason: 403 | CERT manual is internally inconsistent: direct-pressure notes say replace a blood-soaked barrier and do not layer more on top; its 'Rules of Dressing' say redress over the existing dressing. Both are reported in the file.<br>CERT text gives Stage II blood loss as 15%-30% but its Table 3.1 prints 15%-40%; the stage percentages were left out of the file. |
| first-aid-shock.md | 3 | Leg elevation, fluids by mouth, anaphylaxis/epinephrine steps: not in fetched sources; file says so<br>How to test capillary refill: the manual names the sign but does not describe the test | url: https://armypubs.army.mil/epubs/DR_pubs/DR_a/ARN46159-ATP_4-02.11-000-WEB-1.pdf; reason: 406 to fetcher; WebFetch failed (file over size limit)<br>url: https://www.marines.mil/Portals/1/Publications/MCRP%203-02G%20.pdf; reason: 403 | none |
| first-aid-stroke-and-heart-attack-signs.md | 5 | Aspirin or any medicine while waiting for help: not in the fetched pages; file says so<br>NHLBI/NINDS institute pages could not be read (script-rendered or redirected) | url: https://www.nhlbi.nih.gov/health/heart-attack/symptoms; reason: script-rendered; 11 words<br>url: https://www.ninds.nih.gov/health-information/disorders/stroke; reason: redirected to index; 48 words | Stroke treatment window: CDC page says 'within 3 hours'; MedlinePlus says tPA 'within 4 hours'. Both cited in the file.<br>CDC uses B.E. F.A.S.T.; MedlinePlus uses F.A.S.T. Both mentioned. |
| first-aid-wounds-and-infection-signs.md | 4 | Wound closure (strips, sutures), antibiotic ointment, specific pain-reliever names or doses: not in fetched sources | url: https://www.cdc.gov/disasters/hcp/clinical-guidance/emergency-wound-care.html; reason: 404<br>url: https://www.cdc.gov/natural-disasters/psa-toolkit/emergency-wound-care-after-a-natural-disaster.html; reason: 404 | CERT manual says not to irrigate an open-fracture wound, while the CDC fact sheet says to gently flood ordinary wounds with clean water; these apply to different wound types (the open-fracture rule is in first-aid-fractures-and-sprains.md). |
| hazard-chemical-emergency-shelter-in-place.md | 5 | Ready.gov step of putting eyeglasses in household bleach (no dilution/time given, left out)<br>Household chemical emergencies (separate topic) | url: https://www.cdc.gov/chemical-emergencies/response/personal-cleaning-and-disposal-of-contaminated-clothing.html; reason: 404 (guessed URL); used get-chemical-off-body.html instead | none |
| hazard-earthquake.md | 5 | USGS-specific preparedness detail beyond the FAQ page (only the during-earthquake FAQ was fetched)<br>US Disaster Distress Helpline and stadium/mountain advice trimmed for length | url: https://www.usgs.gov/programs/earthquake-hazards/science/what-should-i-do-during-earthquake; reason: 404 (used https://www.usgs.gov/faqs/what-should-i-do-during-earthquake instead) | USGS FAQ allows moving into a hallway or against an inside wall; CDC says do not run to other rooms. Not flagged in text as a conflict: file gives the CDC/Ready sequence (cover under table, else next to interior wall). |
| hazard-extreme-heat.md | 6 | Heat index chart values (not fetched)<br>CDC HeatRisk colour levels (not defined on fetched page) | url: https://www.cdc.gov/extreme-heat/prevention/index.html; reason: 200 but empty body (0 words); used https://www.cdc.gov/heat-health/about/index.html<br>url: https://www.cdc.gov/extreme-heat/signs-symptoms/index.html; reason: 200 but empty body (0 words) | Heat stroke skin: Ready.gov says red, hot and dry skin with no sweat; NWS says hot, red, dry or damp skin. Stated in file.<br>Definition: Ready.gov (above 90 degrees for at least two to three days) vs NWS heat wave (abnormally hot weather generally lasting more than two days); both given. |
| hazard-flood.md | 5 | Flood insurance (NFIP) details - not safety-critical | none | none |
| hazard-hurricane-tropical-storm.md | 5 | Saffir-Simpson categories (not on fetched pages)<br>Season dates, phone/pet/cleanup tips trimmed for length | none | weather.gov/safety/hurricane defines a major hurricane as winds of 111 mph or greater while weather.gov/safety/hurricane-ww gives 115 mph or greater for the Extreme Wind Warning; file only reports the Extreme Wind Warning figure as stated. |
| hazard-landslide.md | 3 | none | none | none |
| hazard-nuclear-radiological-decontamination-and-potassium-iodide.md | 6 | KI dose table by age: deliberately omitted (table was flattened in text extraction and brief forbids unverified doses); file tells reader dose must come from officials/provider/label<br>FDA KI FAQ fetched but not used as a source | url: https://www.cdc.gov/radiation-emergencies/response/decontamination.html; reason: 404 (guessed URL); used prevention/self-decontaminate.html | none |
| hazard-nuclear-radiological-emergency.md | 5 | none | none | none |
| hazard-pandemic-hand-hygiene-and-cleaning.md | 4 | Bleach dilution ratios: the fetched CDC page gives none (links to a separate page not fetched), so none are given | none | none |
| hazard-pandemic-infectious-disease.md | 5 | none | url: https://www.cdc.gov/respiratory-viruses/guidance/index.html; reason: 404 | Ready.gov pandemic page gives fixed measures (six feet, masks in public); CDC respiratory-virus guidance is symptom-based (24 hours improving + fever-free, then 5 days of precautions). File presents each with attribution and says outbreak-specific official guidance takes priority. |
| hazard-power-outage.md | 3 | CDC page dedicated to power outages at the old /disasters/poweroutage path (found current page under /natural-disasters/response/) | url: https://www.cdc.gov/natural-disasters/psa-toolkit/power-outages.html; reason: 404<br>url: https://www.cdc.gov/power-outages/about/index.html; reason: 404 | Food discard wording: Ready.gov says discard food exposed to 40 degrees or higher for two hours or more; CDC says discard refrigerated perishables after 4 hours without power and anything above 40 F. Both given in file. |
| hazard-thunderstorm-and-lightning.md | 5 | NWS advice for boats without a cabin about diving into the water (heading lost in text extraction; ambiguous, left out)<br>NWS cave guidance | none | none |
| hazard-tornado.md | 7 | CDC helmet statement, long-span building advice and NOAA Weather Radio/WEA delivery paragraph trimmed for length<br>CDC advice to get under a door frame in long-span buildings (omitted) | url: https://www.weather.gov/safety/tornado-during; reason: first attempt returned HTTP 000 (network); second attempt 200 and used | Vehicles: CDC and NWS say do not try to outrun a tornado; Ready.gov says you may be able to drive out of its path at right angles if it is visible, far away and traffic is light. Stated in the file with both cited. |
| hazard-tsunami.md | 5 | tsunami.gov and USGS tsunami pages were not fetched; NWS tsunami safety pages cover the content | none | Boats: Ready.gov says "If you are in a boat, go out to sea" / "face the direction of the waves and head out to sea. If you are in a harbor, go inland"; NWS says response depends on circumstances, in general leave boat in harbor and at sea move to a safe depth. Both reported in the file. |
| hazard-volcanic-ash.md | 7 | USGS dedicated ash-preparedness sub-pages (only the USGS ash landing page "Key Actions" was fetched) | url: https://www.usgs.gov/programs/VHP/volcanic-ash; reason: 404<br>url: https://www.usgs.gov/volcanic-ash; reason: 404 | Roof ash: CDC says "Clear roofs of ash" (cautiously); Ready.gov says do not get on your roof to remove ash unless you have guidance or training. Both stated in file.<br>Ash in drinking water: CDC says use another source until tested; USGS says let it settle and use the clear water. Both stated in file. |
| hazard-wildfire-and-smoke.md | 6 | US Forest Service content (site returned 403)<br>Specific AQI-based activity thresholds (AirNow activity guides not fetched)<br>How to build a DIY air cleaner (only mentioned, not specified) | url: https://www.fs.usda.gov/managing-land/fire; reason: 403<br>url: https://www.epa.gov/wildfire-smoke-course/wildfire-smoke-and-your-patients-health-air-quality-index; reason: 404 | none |
| hazard-winter-storm-and-extreme-cold.md | 6 | Wind chill chart table values (only the one worked example on the page is used)<br>Ice Storm Warning criterion and 60 F hypothermia note trimmed for length | none | none |
| practical-children-coping-after-disaster.md | 3 | Infant feeding in emergencies (no Ready.gov infants page found; CDC infant feeding pages not fetched)<br>CDC 'Helping children cope' page (404 at guessed URLs); coping content taken from Ready.gov | url: https://www.cdc.gov/children-and-school-preparedness/caring-for-children/index.html; reason: 404<br>url: https://www.cdc.gov/children-and-school-preparedness/helping-children-cope/index.html; reason: 404 | none |
| practical-children-in-emergencies.md | 6 | Infant feeding in emergencies (no Ready.gov infants page found; CDC infant feeding pages not fetched)<br>CDC 'Helping children cope' page (404 at guessed URLs); coping content taken from Ready.gov | url: https://www.cdc.gov/children-and-school-preparedness/caring-for-children/index.html; reason: 404<br>url: https://www.cdc.gov/children-and-school-preparedness/helping-children-cope/index.html; reason: 404 | none |
| practical-emergency-numbers.md | 12 | 112 (EU/GSM) and any non-US emergency number: no fetched official page states it<br>Text-to-911 basics: FCC pages 403<br>US Poison Help number: not on a page fetched by this group | url: https://www.fcc.gov/consumers/guides/911-wireless-services; reason: 403 (fetcher and WebFetch)<br>url: https://www.fcc.gov/consumers/guides/what-you-need-know-about-text-911; reason: 403 (fetcher and WebFetch)<br>url: https://travel.state.gov/content/travel/en/international-travel/before-you-go/your-health-abroad.html; reason: 403 (WebFetch)<br>url: https://www.nhtsa.gov/road-safety/emergency-medical-services; reason: 403<br>url: https://www.usa.gov/911-emergency; reason: 404 | none |
| practical-food-safety-after-flood-or-outage.md | 3 | Item-by-item keep/discard chart (lives on foodsafety.gov, blocked)<br>Safe minimum internal cooking temperatures (not on fetched pages) | url: fsis.usda.gov / foodsafety.gov; reason: 403 per brief, not attempted | Refrigerated perishables above 40°F: FDA and CDC say discard after 4 hours; Ready.gov says two hours or more (stated in file).<br>Sanitizing dishes/surfaces after a flood: CDC 1 cup bleach per 5 gallons, soak 1 minute; FDA 1 tablespoon per gallon, immerse 15 minutes (both stated).<br>1 cup of bleach: FDA writes 250 mL, CDC 240 mL (noted in file). |
| practical-generators-stoves-candles.md | 11 | CPSC portable generator page (404)<br>USFA carbon monoxide / generator pages (404)<br>Fuel storage quantities | url: https://www.cpsc.gov/Safety-Education/Safety-Education-Centers/Portable-Generators; reason: 404<br>url: https://www.usfa.fema.gov/prevention/home-fires/prevent-fires/carbon-monoxide/; reason: 404 | Generator distance wording: CDC CO page "more than 20 feet"; CPSC/Ready.gov/NWS/CDC winter page "at least 20 feet". Stated. |
| practical-mental-health-and-coping.md | 6 | SAMHSA warning-signs and coping-tips pages (403)<br>Disaster Distress Helpline text short codes: not on any fetched page, not included | url: https://www.samhsa.gov/find-help/helplines/disaster-distress-helpline; reason: 403 (fetcher and WebFetch)<br>url: https://www.samhsa.gov/find-help/disaster-distress-helpline; reason: 403<br>url: https://www.cdc.gov/natural-disasters/psa-toolkit/coping-with-a-disaster.html; reason: 404 | none |
| practical-older-adults-in-emergencies.md | 2 | CDC older-adult emergency page (404); FEMA 'Take Control in 1, 2, 3' guide PDF not fetched, only its summary on Ready.gov | url: https://www.cdc.gov/aging/publications/features/older-adult-emergency.html; reason: 404<br>url: https://www.cdc.gov/emergency-preparedness-older-adults/about/index.html; reason: 404 | none |
| practical-people-with-disabilities-emergency-kit.md | 2 | none | url: https://www.cdc.gov/ncbddd/disabilityandhealth/emergencypreparedness.html; reason: 404 | Voluntary registries: Ready.gov suggests contacting local emergency management about registries; CDC says do not depend on registries. Stated in the file.<br>Kit duration: Ready.gov 'several days' vs CDC easy-read 'at least a week'. Stated in the file. |
| practical-people-with-disabilities-in-emergencies.md | 3 | none | url: https://www.cdc.gov/ncbddd/disabilityandhealth/emergencypreparedness.html; reason: 404 | Voluntary registries: Ready.gov suggests contacting local emergency management about registries; CDC says do not depend on registries. Stated in the file.<br>Kit duration: Ready.gov 'several days' vs CDC easy-read 'at least a week'. Stated in the file. |
| practical-pets-health-and-after-disaster.md | 2 | Pet first aid procedures (CDC only refers to AVMA, a non-government source)<br>Pet-friendly hotel phone numbers and RedRover number (commercial/non-government services) left out | none | Pet food/water quantity: Ready.gov 'several days' supply' vs CDC checklist '2-week supply'. Stated in the file. |
| practical-pets-in-emergencies.md | 3 | Pet first aid procedures (CDC only refers to AVMA, a non-government source)<br>Pet-friendly hotel phone numbers and RedRover number (commercial/non-government services) left out | none | Pet food/water quantity: Ready.gov 'several days' supply' vs CDC checklist '2-week supply'. Stated in the file. |
| practical-sanitation-and-waste.md | 10 | Improvised/emergency toilets, latrines, bagging and disposal of human waste: no allowed fetched page gave instructions; file says so explicitly<br>Safe diapering steps (CDC fact sheet is a PDF/image page with no text in the HTML)<br>Septic system Q&A detail (EPA page 404) | url: https://www.cdc.gov/water-emergency/hygiene-sanitation/index.html; reason: 404<br>url: https://www.epa.gov/septic/septic-systems-what-do-after-flood; reason: 404 | none |
| practical-shelter-and-staying-warm.md | 7 | NPS content (no suitable page found)<br>How to build a snow cave or lean-to (NWS only names them)<br>Wind chill figures | url: https://www.nps.gov/articles/hypothermia.htm; reason: 404 | none |
| practical-signalling-and-navigation.md | 5 | Ground-to-air symbol codes, whistle/light signal counts (e.g. groups of three), direction finding without a compass, STOP acronym: no fetchable official source<br>US Army survival manual: not fetched from an official host, not used | url: https://www.fs.usda.gov/visit/know-before-you-go/if-you-get-lost; reason: 403 (fetcher and WebFetch)<br>url: https://www.nps.gov/articles/000/what-to-do-if-you-get-lost.htm; reason: 404<br>url: https://www.nps.gov/subjects/healthandsafety/be-prepared.htm; reason: 404<br>url: https://www.nps.gov/romo/planyourvisit/hiking_essentials.htm; reason: no response | none |
| practical-signalling-distress-equipment-on-water.md | 2 | Sound signal patterns for distress beyond Annex IV<br>Float plan form details | url: https://www.uscgboating.org/recreational-boaters/visual-distress-signals.php; reason: 404<br>url: https://www.navcen.uscg.gov/distress-signals; reason: 404 | Order of MAYDAY message items: navcen Radio Information page lists nature of distress, assistance, then persons on board; Boater's Guide lists persons on board first. Stated in the file. |
| practical-signalling-distress-on-water.md | 3 | Sound signal patterns for distress beyond Annex IV<br>Float plan form details | url: https://www.uscgboating.org/recreational-boaters/visual-distress-signals.php; reason: 404<br>url: https://www.navcen.uscg.gov/distress-signals; reason: 404 | Order of MAYDAY message items: navcen Radio Information page lists nature of distress, assistance, then persons on board; Boater's Guide lists persons on board first. Stated in the file. |
| prep-emergency-kit.md | 3 | Printable supply checklist PDF content beyond the web page (not needed) | none | none |
| prep-family-communication-plan.md | 5 | 112 for the EU and other countries' emergency numbers: no fetchable allowed US-government page stating it; file tells reader to note the local number in advance<br>Longer FEMA communication-plan guide (2021 PDF link redirects to the online form, which has no text) | url: https://www.ready.gov/sites/default/files/2021-04/family-emergency-communication-plan.pdf; reason: redirects to https://www.ready.gov/plan-form (no PDF)<br>url: https://www.fema.gov/sites/default/files/2020-03/create-your-family-emergency-communication-plan.pdf; reason: 404<br>url: https://www.fcc.gov/ (911 guides, fetched earlier by another agent); reason: 403 | none |
| prep-food-storage.md | 4 | none | url: fsis.usda.gov / foodsafety.gov; reason: 403 per brief, not attempted | Dry ice figures differ (Ready.gov 25 lb/10 cu ft/3-4 days; FDA 50 lb/18 cu ft/2 days) - different freezers, both stated |
| prep-water-storage.md | 4 | none | none | Duration: Ready.gov says 'several days'; CDC says 3 days minimum and a 2-week supply if possible (both stated in file) |
| water-making-water-safe.md | 4 | EPA granular calcium hypochlorite (HTH) recipe: omitted for length and because it is a two-stage dilution that is easy to misapply; available on the EPA page<br>Taste-improvement tips (pinch of salt, pouring between containers after boiling) | url: https://www.cdc.gov/water-emergency/about/how-to-make-water-safe-in-an-emergency.html; reason: 404; current page is https://www.cdc.gov/water-emergency/about/index.html | High-altitude boil threshold: EPA 'above 5,000 feet (1,000 meters)' vs CDC 'above 6,500 feet' (both 3 minutes). EPA's own metric equivalent is inconsistent (5,000 ft is about 1,500 m); quoted verbatim, not corrected.<br>Bleach for 1 gallon: EPA 8 drops of 6% or 6 drops of 8.25%; CDC 8 drops for any 5%-9% bleach; Ready.gov 1/8 teaspoon of 5.25-6.0%; FDA 1/8 teaspoon (or 8 drops) of 5.25%.<br>5-gallon figure exists only in CDC (40 drops / 2½ mL / ½ teaspoon); EPA gives 4 and 8 gallons instead.<br>Iodine: EPA lists 2% tincture of iodine as an alternative; Ready.gov says iodine is not recommended and should not be used; CDC gives health cautions.<br>Ready.gov water page is dated 02/22/2021 and names 5.25-6.0% bleach; EPA (2026) names 6% or 8.25%. |

## Topics skipped or only partly covered

- topic: first-aid-choking.md; why: No allowed federal source with response steps could be fetched: MedlinePlus choking summary and CDC choking-hazards page give only prevention/overview; Army manuals blocked (armypubs 406, marines.mil 403, WebFetch size limit); only state/city .gov pages and commercial/AHA/Red Cross pages have the steps, which are not allowed sources.
- topic: US Forest Service 'If you get lost' guidance; why: fs.usda.gov returned 403 to the fetcher and to WebFetch
- topic: US Army survival manual techniques; why: not fetched from an official host; nothing from it used
- topic: 112 / non-US emergency numbers and text-to-911; why: FCC, 911.gov, travel.state.gov all 403; no fetched page states them
- topic: SAMHSA disaster distress pages; why: 403; helpline details taken from NIMH and CDC pages instead
- Choking (adult, child, infant): no file. No allowed federal page with response steps could be fetched.
- CPR for infants: not covered; the single fetched source (MedlinePlus CPR summary) gives adult/teen steps and brief points for children only.
- Improvised toilets and disposal of human waste: not covered in practical-sanitation-and-waste.md; no fetched allowed page gives instructions.
- Home-made oral rehydration recipe: not given; no fetched US-government page states one. Only packet preparation is described.
- Emergency numbers outside the United States (112 and others) and text-to-911: not sourced (fcc.gov, 911.gov and travel.state.gov refused the fetcher). Only 911 is stated; readers are told to write down local numbers.
- Item-by-item keep/discard food chart and cooking temperatures: fsis.usda.gov and foodsafety.gov refused the fetcher.
- Ground-to-air signals, whistle/light signal counts, navigation without a compass: not sourced; US Forest Service pages refused the fetcher and no Army manual could be fetched from an official host.
- Potassium iodide doses: deliberately not given (the CDC dose table did not survive text extraction).

## Unit conversions added by the authors
Metric values written as "about X" next to a US unit are simple conversions added by the authors, not source figures. No medication or disinfectant amount was converted. All were re-checked arithmetically.

- 0 F -> about -18 C
- 0°F -> about -18°C
- 1 US gallon -> about 3.8 litres
- 1 US quart -> about 0.95 litre
- 1 gallon -> about 3.8 litres
- 1 gallon -> about 3.8 litres (water storage only; bleach mixture left in source units)
- 10 feet -> about 3 metres
- 100 feet -> about 30 metres
- 103 F -> about 39.4 C
- 12 inches -> about 30 centimetres
- 12 inches -> about 30 cm
- 140°F -> about 60°C
- 180 F to over 200 F -> about 82 C to over 93 C
- 2 feet -> about 60 cm
- 2 inches -> about 5 cm
- 20 feet -> about 6 metres
- 3 feet -> about 0.9 m
- 3 feet -> about 0.9 metres
- 3 x 3 feet -> about 0.9 x 0.9 m
- 30 feet -> about 9 m
- 4 by 4 inch -> about 10 by 10 cm
- 40 F -> about 4 C
- 40°F -> about 4°C
- 45°F -> about 7°C
- 50°F–70°F -> about 10–21°C
- 6 inches -> about 15 cm
- 8,000 feet -> about 2,400 m
- 90 degrees F -> about 32 C
- 90°F -> about 32°C
- 95 F -> about 35 C
- 95 degrees F -> about 35 C
- one foot -> about 30 cm
- one mile -> about 1.6 km
- six feet -> about 1.8 m
- six inches -> about 15 cm
- three feet -> about 0.9 m

## Second-pass check
1. Automated, whole pack: every source URL behind a recorded safety-critical figure (147 URLs) was downloaded again into a fresh folder after writing. For each of 394 recorded figures the check confirmed that (a) the verbatim source quote containing the figure is present on the re-fetched page and (b) the figure text is present in the pack file. Result: 394 of 394 passed, 0 mismatches.
2. Manual sample: 65 of those figures, chosen from the most safety-critical files, were read side by side (pack sentence against re-fetched source sentence) to confirm the meaning matches, not only the number. Result: 65 of 65 consistent; no corrections were needed. Two truncated quotes (burn cooling time, ORS packet volume) were completed by reading the re-fetched text.
3. Limits of this check: it covers recorded figures, not every sentence. Step wording and ordering were checked by the writing pass only.

### Manual sample (file, figure, pack sentence, source sentence)

```
1. water-making-water-safe.md | figure: Bring clear water to a rolling boil for 1 minute
   pack: 1. Bring clear water to a rolling boil for 1 minute. [1][2][3][4]
   source (https://www.cdc.gov/water-emergency/about/index.html): Bring clear water to a rolling boil for 1 minute (at elevations above 6,500 feet, boil for 3 minutes).
   outcome: match
2. water-making-water-safe.md | figure: "At altitudes above 5,000 feet (1,000 meters), boil water for three minutes."
   pack: - EPA: "At altitudes above 5,000 feet (1,000 meters), boil water for three minutes." [1]
   source (https://www.epa.gov/ground-water-and-drinking-water/emergency-disinfection-drinking-water): Bring water to a rolling boil for at least one minute. At altitudes above 5,000 feet (1,000 meters), boil water for three minutes.
   outcome: match
3. water-making-water-safe.md | figure: "at elevations above 6,500 feet, boil for 3 minutes"
   pack: - CDC: "at elevations above 6,500 feet, boil for 3 minutes". [2]
   source (https://www.cdc.gov/water-emergency/about/index.html): at elevations above 6,500 feet, boil for 3 minutes
   outcome: match
4. water-making-water-safe.md | figure: | 1 gallon | 8 drops | 6 drops |
   pack: | 1 gallon | 8 drops | 6 drops |
   source (https://www.epa.gov/ground-water-and-drinking-water/emergency-disinfection-drinking-water): | 1 gallon | 8 drops | 6 drops
   outcome: match
5. water-making-water-safe.md | figure: | 1 quart/liter | 2 drops | 2 drops |
   pack: | 1 quart/liter | 2 drops | 2 drops |
   source (https://www.epa.gov/ground-water-and-drinking-water/emergency-disinfection-drinking-water): | 1 quart/liter | 2 drops | 2 drops
   outcome: match
6. water-making-water-safe.md | figure: | 2 gallons | 16 drops (1/4 tsp) | 12 drops (1/8 teaspoon) |
   pack: | 2 gallons | 16 drops (1/4 tsp) | 12 drops (1/8 teaspoon) |
   source (https://www.epa.gov/ground-water-and-drinking-water/emergency-disinfection-drinking-water): | 2 gallons | 16 drops (1/4 tsp) | 12 drops (1/8 teaspoon)
   outcome: match
7. water-making-water-safe.md | figure: | 4 gallons | 1/3 teaspoon | 1/4 teaspoon |
   pack: | 4 gallons | 1/3 teaspoon | 1/4 teaspoon |
   source (https://www.epa.gov/ground-water-and-drinking-water/emergency-disinfection-drinking-water): | 4 gallons | 1/3 teaspoon | 1/4 teaspoon
   outcome: match
8. water-making-water-safe.md | figure: | 8 gallons | 2/3 teaspoon | 1/2 teaspoon |
   pack: | 8 gallons | 2/3 teaspoon | 1/2 teaspoon |
   source (https://www.epa.gov/ground-water-and-drinking-water/emergency-disinfection-drinking-water): | 8 gallons | 2/3 teaspoon | 1/2 teaspoon
   outcome: match
9. first-aid-cpr.md | figure: about 2 inches deep (about 5 cm)
   pack: 4. Push straight down, hard and fast, to about 2 inches deep (about 5 cm). [1]
   source (https://medlineplus.gov/cpr.html): Push straight down, hard and fast to about 2 inches deep.
   outcome: match
10. first-aid-cpr.md | figure: about 100 to 120 pushes per minute
   pack: 5. Keep a steady pace of about 100 to 120 pushes per minute. [1]
   source (https://medlineplus.gov/cpr.html): Go at a steady pace of about 100 to 120 pushes per minute.
   outcome: match
11. first-aid-cpr.md | figure: After every 30 compressions
   pack: If you have had CPR training, you can give breaths as well as compressions. After every 30 compressions: [1]
   source (https://medlineplus.gov/cpr.html): If you've had CPR training, you can give breaths along with chest compressions. After every 30 compressions:
   outcome: match
12. first-aid-cpr.md | figure: give 2 breaths, each lasting about 1 second
   pack: 2. Pinch the person's nose shut and give 2 breaths, each lasting about 1 second.
   source (https://medlineplus.gov/cpr.html): Pinch the person's nose shut and give 2 breaths, each lasting about 1 second.
   outcome: match
13. first-aid-severe-bleeding.md | figure: within five minutes
   pack: - A person who is bleeding heavily "can die from blood loss within five minutes", so the people nearest to the injured person are the ones best placed to help. [4]
   source (https://www.dhs.gov/stopthebleed): A person who is bleeding can die from blood loss within five minutes
   outcome: match
14. first-aid-severe-bleeding.md | figure: approximately five litres
   pack: - The average person has approximately five litres of blood. Losing about half of it leads to irreversible shock, which cannot be reversed by any later treatment. [1][2]
   source (https://www.ready.gov/sites/default/files/2019.CERT_.Basic_.PM_FINAL_508c.pdf): The average person has approximately five liters of blood
   outcome: match
15. first-aid-severe-bleeding.md | figure: about half
   pack: - The average person has approximately five litres of blood. Losing about half of it leads to irreversible shock, which cannot be reversed by any later treatment. [1][2]
   source (https://www.ready.gov/sites/default/files/2019.CERT_.Basic_.PM_FINAL_508c.pdf): in irreversible shock. This means that if you lose about half of your body
   outcome: match
16. first-aid-burns.md | figure: not more than one minute
   pack: 2. If the skin or clothing is still hot, cool it by putting it in cool water for not more than one minute, or by covering it with clean compresses that have been soaked in cool water and wrung out. [1]
   source (https://www.ready.gov/sites/default/files/2019.CERT_.Basic_.PM_FINAL_508c.pdf): Cool skin or clothing, if they are still hot, by immersing them in cool water for not
   outcome: match
17. first-aid-burns.md | figure: Do not use ice
   pack: 4. Do not use ice. [1]
   source (https://www.ready.gov/sites/default/files/2019.CERT_.Basic_.PM_FINAL_508c.pdf): Do not use ice. Ice causes vessel constriction.
   outcome: match
18. first-aid-burns.md | figure: at least 10 minutes
   pack: 4. Flush the chemical from the skin with lots of cool running water for at least 10 minutes.
   source (https://www.ready.gov/sites/default/files/2019.CERT_.Basic_.PM_FINAL_508c.pdf): Use lots of cool running water to flush the chemical from the skin for at least 10
   outcome: match
19. first-aid-heat-illness.md | figure: 106°F or higher within 10 to 15 minutes
   pack: - Heat stroke is the most serious. The body can no longer control its temperature, and body temperature "can rise to 106°F or higher within 10 to 15 minutes". [1] MedlinePlus gives this as above 106 °F (41 °C). [3]
   source (https://www.cdc.gov/niosh/heat-stress/about/illnesses.html): the body temperature can rise to 106°F or higher within 10 to 15 minutes
   outcome: match
20. first-aid-heat-illness.md | figure: 106 °F (41 °C)
   pack: - Heat stroke is the most serious. The body can no longer control its temperature, and body temperature "can rise to 106°F or higher within 10 to 15 minutes". [1] MedlinePlus gives this as above 106 °F (41 °C). [3]
   source (https://medlineplus.gov/heatillness.html): body temperature may rise above 106 °F (41 °C) in minutes
   outcome: match
21. first-aid-heat-illness.md | figure: above 103°F
   pack: The National Weather Service (NWS) also lists a throbbing headache, nausea, dizziness, a rapid and strong pulse, fainting, and a body temperature above 103°F. [2]
   source (https://www.weather.gov/safety/heat-illness): body temperature above 103°F
   outcome: match
22. first-aid-hypothermia-and-frostbite.md | figure: below 95 °F (35 °C)
   pack: - A body temperature below 95 °F (35 °C) is a medical emergency. [1][4]
   source (https://medlineplus.gov/hypothermia.html): A body temperature below 95 °F (35 °C) is a medical emergency
   outcome: match
23. first-aid-hypothermia-and-frostbite.md | figure: below 95° F
   pack: If you see any of these signs, take the person's temperature. If it is below 95° F, get medical attention immediately. [1]
   source (https://www.cdc.gov/winter-weather/prevention/index.html): If it is below 95° F, get medical attention immediately!
   outcome: match
24. first-aid-hypothermia-and-frostbite.md | figure: above 40°F
   pack: - It does not have to be freezing. CDC says hypothermia can occur at cool temperatures (above 40°F) if a person is chilled by rain, sweat or cold water. [1] The National Weather Service (NWS) says it can occur in temperatures as warm as 60°F, particularly in w
   source (https://www.cdc.gov/winter-weather/prevention/index.html): it can occur even at cool temperatures (above 40°F)
   outcome: match
25. first-aid-carbon-monoxide-poisoning.md | figure: more than 20 feet
   pack: - Use generators outside only: more than 20 feet away from any window, door or vent (CDC), or at least 20 feet away from the home with the exhaust facing away (CPSC). [1][4]
   source (https://www.cdc.gov/carbon-monoxide/about/index.html): Only use generators outside, more than 20 feet away from any windows, doors, and vents.
   outcome: match
26. first-aid-carbon-monoxide-poisoning.md | figure: at least 20 feet
   pack: - Use generators outside only: more than 20 feet away from any window, door or vent (CDC), or at least 20 feet away from the home with the exhaust facing away (CPSC). [1][4]
   source (https://www.cpsc.gov/Safety-Education/Safety-Education-Centers/Carbon-Monoxide-Information-Center): at least 20 feet away from homes with exhaust facing away
   outcome: match
27. practical-generators-stoves-candles.md | figure: at least 20 feet
   pack: 3. Keep it at least 20 feet from any window, door or vent. CDC's carbon monoxide page words this as "more than 20 feet"; CPSC, Ready.gov, the National Weather Service and CDC's winter storm page say at least 20 feet. Ready.gov adds attached garages to the list
   source (https://www.ready.gov/power-outages): at least 20 feet away from windows, doors and attached garages
   outcome: match
28. practical-generators-stoves-candles.md | figure: more than 20 feet
   pack: 3. Keep it at least 20 feet from any window, door or vent. CDC's carbon monoxide page words this as "more than 20 feet"; CPSC, Ready.gov, the National Weather Service and CDC's winter storm page say at least 20 feet. Ready.gov adds attached garages to the list
   source (https://www.cdc.gov/carbon-monoxide/about/index.html): Only use generators outside, more than 20 feet away from any windows, doors, and vents.
   outcome: match
29. practical-generators-stoves-candles.md | figure: at least 3 feet
   pack: 1. Keep anything that can burn at least 3 feet from all heat sources, including fireplaces, wood stoves, radiators, space heaters and candles. [10][7]
   source (https://www.usfa.fema.gov/prevention/home-fires/prevent-fires/heating/): Keep anything that can burn at least 3 feet from all heat sources
   outcome: match
30. practical-food-safety-after-flood-or-outage.md | figure: 4 hours in a refrigerator
   pack: - 4 hours in a refrigerator;
   source (https://www.cdc.gov/food-safety/foods/keep-food-safe-after-emergency.html): If the doors stay closed, food will stay safe up to: 4 hours in a refrigerator, 48 hours in a full freezer, 24 hours in a half-full freezer.
   outcome: match
31. practical-food-safety-after-flood-or-outage.md | figure: between 40 and 140 degrees Fahrenheit (about 4 to 60°C)
   pack: Bacteria in food grow rapidly at temperatures between 40 and 140 degrees Fahrenheit (about 4 to 60°C). [3]
   source (https://www.ready.gov/food): Bacteria in food grow rapidly at temperatures between 40 and 140 degrees Fahrenheit
   outcome: match
32. practical-food-safety-after-flood-or-outage.md | figure: above 40°F (about 4°C) for 4 hours or more
   pack: - FDA: discard refrigerated perishable food that has been above 40°F (about 4°C) for 4 hours or more. Perishable foods measured at 45°F (about 7°C) or below with a food thermometer should be safe, but should be cooked and eaten as soon as possible. [1]
   source (https://www.fda.gov/food/buy-store-serve-safe-food/food-and-water-safety-during-power-outages-and-floods): that has been at refrigerator temperatures above 40°F for 4 hours or more
   outcome: match
33. practical-food-safety-after-flood-or-outage.md | figure: 45°F (about 7°C) or below
   pack: - FDA: discard refrigerated perishable food that has been above 40°F (about 4°C) for 4 hours or more. Perishable foods measured at 45°F (about 7°C) or below with a food thermometer should be safe, but should be cooked and eaten as soon as possible. [1]
   source (https://www.fda.gov/food/buy-store-serve-safe-food/food-and-water-safety-during-power-outages-and-floods): Perishable foods with temperatures that are 45°F or below (measured with a food thermometer) should be safe, but should be cooked and consumed as soon as possible.
   outcome: match
34. practical-food-safety-after-flood-or-outage.md | figure: above 40 degrees Fahrenheit for two hours or more
   pack: The sources differ on timing. FDA and CDC use 4 hours for refrigerated food. [1][2] Ready.gov says to discard perishable food such as meat, poultry, fish, eggs or leftovers that has been above 40 degrees Fahrenheit for two hours or more. [3] The two-hour figur
   source (https://www.ready.gov/food): that have been above 40 degrees Fahrenheit for two hours or more.
   outcome: match
35. hazard-nuclear-radiological-decontamination-and-potassium-iodide.md | figure: can remove up to 90% of radioactive material
   pack: 1. Take off your outer layer of clothing, before entering the shelter if you can. This "can remove up to 90% of radioactive material". Do it carefully so that dust is not shaken loose and breathed in. [1][2][4]
   source (https://www.cdc.gov/radiation-emergencies/prevention/self-decontaminate.html): Taking off your outer layer of clothing can remove up to 90% of radioactive material
   outcome: match
36. hazard-nuclear-radiological-decontamination-and-potassium-iodide.md | figure: must be taken within 24 hours before or 4 hours after exposure to be most effective
   pack: - CDC states that KI "must be taken within 24 hours before or 4 hours after exposure to be most effective", and that one dose protects for 24 hours; officials will say if another is needed. [5]
   source (https://www.cdc.gov/radiation-emergencies/treatment/potassium-iodide.html): KI must be taken within 24 hours before or 4 hours after exposure to be most effective
   outcome: match
37. hazard-nuclear-radiological-decontamination-and-potassium-iodide.md | figure: one dose protects for 24 hours
   pack: - CDC states that KI "must be taken within 24 hours before or 4 hours after exposure to be most effective", and that one dose protects for 24 hours; officials will say if another is needed. [5]
   source (https://www.cdc.gov/radiation-emergencies/treatment/potassium-iodide.html): One dose of KI offers protection for 24 hours
   outcome: match
38. hazard-nuclear-radiological-decontamination-and-potassium-iodide.md | figure: people under 40 and women who are pregnant or breastfeeding
   pack: - KI is recommended only for people under 40 and women who are pregnant or breastfeeding. Adults over 40 should take it only when officials recommend it. People with certain medical conditions, including known iodine sensitivity, should not take it or should a
   source (https://www.cdc.gov/radiation-emergencies/treatment/potassium-iodide.html): KI is recommended only for people under 40 and women who are pregnant or breastfeeding
   outcome: match
39. first-aid-allergic-reaction-anaphylaxis.md | figure: give the person the injection right away
   pack: 2. If an epinephrine auto-injector is available, give the person the injection right away. [1]
   source (https://medlineplus.gov/anaphylaxis.html): If an auto-injector is available, give the person the injection right away.
   outcome: match
40. first-aid-allergic-reaction-anaphylaxis.md | figure: a few minutes to a few hours
   pack: - For food allergy, symptoms may appear from within a few minutes to a few hours after eating the food. [2]
   source (https://www.fda.gov/food/buy-store-serve-safe-food/food-allergies-what-you-need-know): symptoms may appear from within a few minutes to a few hours
   outcome: match
41. first-aid-allergic-reaction-anaphylaxis.md | figure: NO absolute contraindications
   pack: - CDC guidance written for health care providers states: "The first and most important therapy in anaphylaxis is epinephrine. There are NO absolute contraindications to epinephrine in the setting of anaphylaxis." [4]
   source (https://www.cdc.gov/vaccines/hcp/imz-best-practices/preventing-managing-adverse-reactions.html): There are NO absolute contraindications to epinephrine in the setting of anaphylaxis.
   outcome: match
42. first-aid-dehydration-and-oral-rehydration.md | figure: 3 hours or more
   pack: - No wet diapers for 3 hours or more [1]
   source (https://medlineplus.gov/dehydration.html): No wet diapers for 3 hours or more
   outcome: match
43. first-aid-dehydration-and-oral-rehydration.md | figure: generally 1 L
   pack: - To prepare: add 1 packet to the volume of boiled or treated water stated on the packet, "generally 1 L". Always follow the volume printed on the packet. [6]
   source (https://www.cdc.gov/yellow-book/hcp/preparing-international-travelers/travelers-diarrhea.html): ORS is prepared by adding 1 packet to the indicated volume of boiled or treated water
   outcome: match
44. first-aid-dehydration-and-oral-rehydration.md | figure: more than 99%
   pack: - Many people can be completely rehydrated by drinking ORS. With timely rehydration therapy, more than 99% of cholera patients survive. [2]
   source (https://www.cdc.gov/cholera/treatment/index.html): With timely rehydration therapy, more than 99% of cholera patients survive.
   outcome: match
45. hazard-thunderstorm-and-lightning.md | figure: at least 30 minutes
   pack: - Wait at least 30 minutes after the last thunder before going back outside. The beginning and the end of a storm are the most dangerous times. [3][4]
   source (https://www.cdc.gov/lightning/safety/index.html): Don't resume outdoor activities for at least 30 minutes after the storm
   outcome: match
46. hazard-thunderstorm-and-lightning.md | figure: more than 10 miles
   pack: - Blue sky does not mean you are safe: lightning can strike more than 10 miles from a storm. [4]
   source (https://www.cdc.gov/lightning/safety/index.html): Lightning can strike more than 10 miles from a storm
   outcome: match
47. hazard-flood.md | figure: 6 inches (about 15 cm)
   pack: - 6 inches (about 15 cm) of fast-moving water can knock over an adult. [1][3]
   source (https://www.weather.gov/safety/flood-turn-around-dont-drown): A mere 6 inches of fast-moving flood water can knock over an adult.
   outcome: match
48. hazard-flood.md | figure: 12 inches (about 30 cm) of rushing water can carry away most cars, and 2 feet (about 60 cm)
   pack: - 12 inches (about 30 cm) of rushing water can carry away most cars, and 2 feet (about 60 cm) can carry away SUVs and trucks. [3]
   source (https://www.weather.gov/safety/flood-turn-around-dont-drown): It takes just 12 inches of rushing water to carry away most cars and just 2 feet of rushing water can carry away SUVs and trucks.
   outcome: match
49. hazard-flood.md | figure: 6 inches
   pack: - 6 inches (about 15 cm) of fast-moving water can knock over an adult. [1][3]
   source (https://www.ready.gov/floods): just six inches of moving water can knock you down, and one foot of moving water can sweep your vehicle away
   outcome: match
50. first-aid-seizures.md | figure: more than 5 minutes
   pack: 6. Time the seizure. If it lasts more than 5 minutes, get immediate medical attention or call the emergency number. [1]
   source (https://www.cdc.gov/epilepsy/first-aid-for-seizures/index.html): Time the seizure to track if it lasts more than 5 minutes. If it does, seek immediate medical attention or call 911.
   outcome: match
51. first-aid-seizures.md | figure: from 30 seconds to 2 minutes
   pack: - Most seizures last from 30 seconds to 2 minutes and do not cause lasting harm. [2]
   source (https://medlineplus.gov/seizures.html): Most seizures last from 30 seconds to 2 minutes and do not cause lasting harm.
   outcome: match
52. first-aid-stroke-and-heart-attack-signs.md | figure: within 3 hours
   pack: Why time matters: the CDC states that the stroke treatments that work best are available only if the stroke is recognised and diagnosed within 3 hours of the first symptoms. MedlinePlus states that the clot-dissolving medicine tPA can only be given within 4 ho
   source (https://www.cdc.gov/stroke/signs-symptoms/index.html): only if the stroke is recognized and diagnosed within 3 hours of the first symptoms
   outcome: match
53. first-aid-stroke-and-heart-attack-signs.md | figure: within 4 hours
   pack: Why time matters: the CDC states that the stroke treatments that work best are available only if the stroke is recognised and diagnosed within 3 hours of the first symptoms. MedlinePlus states that the clot-dissolving medicine tPA can only be given within 4 ho
   source (https://medlineplus.gov/stroke.html): You can only get this medicine within 4 hours of when your symptoms started.
   outcome: match
54. first-aid-poisoning.md | figure: 1-800-222-1222
   pack: 2. Otherwise, if you suspect a poisoning, call the poison control center right away. In the United States the number is 1-800-222-1222. [1][2]
   source (https://medlineplus.gov/poisoning.html): call your local poison control center at 1-800-222-1222 right away
   outcome: match
55. first-aid-poisoning.md | figure: 1-800-222-1222
   pack: 2. Otherwise, if you suspect a poisoning, call the poison control center right away. In the United States the number is 1-800-222-1222. [1][2]
   source (https://www.epa.gov/pesticide-incidents/first-aid-case-pesticide-exposure): Call the Poison Control Center at (800) 222-1222
   outcome: match
56. prep-water-storage.md | figure: Store at least 1 gallon (about 3.8 litres) of water per person per day
   pack: - Store at least 1 gallon (about 3.8 litres) of water per person per day. [1][2]
   source (https://www.ready.gov/water): Store at least one gallon of water per person per day
   outcome: match
57. prep-water-storage.md | figure: store enough for 3 days, and try to store a 2-week supply if possible
   pack: - CDC: store enough for 3 days, and try to store a 2-week supply if possible. This water is for drinking, cooking, brushing teeth and other uses. [2]
   source (https://www.cdc.gov/water-emergency/about/how-to-create-and-store-an-emergency-water-supply.html): Try to store a 2-week supply if possible.
   outcome: match
58. prep-water-storage.md | figure: about three quarters of a gallon of fluid daily
   pack: - Ready.gov: store this amount "for several days, for drinking and sanitation". A normally active person needs about three quarters of a gallon of fluid daily from water and other beverages. [1]
   source (https://www.ready.gov/water): A normally active person needs about three quarters of a gallon of fluid daily
   outcome: match
59. practical-sanitation-and-waste.md | figure: Scrub for at least 20 seconds
   pack: 3. Scrub for at least 20 seconds. [1][3]
   source (https://www.cdc.gov/clean-hands/about/index.html): Scrub your hands for at least 20 seconds.
   outcome: match
60. practical-sanitation-and-waste.md | figure: at least 60% alcohol
   pack: - Use an alcohol-based hand sanitizer that contains at least 60% alcohol (check the label). [1][2][7]
   source (https://www.cdc.gov/water-emergency/safety/guidelines-for-personal-hygiene-during-an-emergency.html): use an alcohol-based hand sanitizer that contains at least 60% alcohol
   outcome: match
61. practical-sanitation-and-waste.md | figure: around 20 seconds
   pack: - Apply it to the palm of one hand, cover all surfaces of both hands, and rub until dry, around 20 seconds. Do not rinse or wipe it off before it is dry. [7]
   source (https://www.cdc.gov/clean-hands/about/hand-sanitizer.html): Rub your hands and fingers together until they are dry. This should take around 20 seconds.
   outcome: match
62. hazard-tsunami.md | figure: travel 20-30 miles per hour with waves 10-100 feet high
   pack: - According to Ready.gov, tsunamis can "travel 20-30 miles per hour with waves 10-100 feet high". [1]
   source (https://www.ready.gov/tsunamis): Travel 20-30 miles per hour with waves 10-100 feet high
   outcome: match
63. hazard-earthquake.md | figure: 20 seconds or more
   pack: - CDC says that if severe shaking lasts 20 seconds or more, you should immediately evacuate to high ground, because a tsunami may have been generated. Do not wait for an official warning. [3]
   source (https://www.cdc.gov/earthquakes/safety/stay-safe-during-an-earthquake.html): If severe shaking lasts 20 seconds or more, immediately evacuate to high ground
   outcome: match
64. hazard-power-outage.md | figure: less than 20 feet from any window, door or vent
   pack: - Never use a generator, pressure washer or any gasoline-powered engine inside a home, basement or garage, or less than 20 feet from any window, door or vent. This applies even if doors or windows are open. [2]
   source (https://www.cdc.gov/natural-disasters/response/what-to-do-protect-yourself-during-a-power-outage.html): inside your home, basement, or garage or less than 20 feet from any window, door, or vent.
   outcome: match
65. hazard-power-outage.md | figure: 48 hours
   pack: - A full freezer keeps food safe for 48 hours.
   source (https://www.cdc.gov/natural-disasters/response/what-to-do-protect-yourself-during-a-power-outage.html): A full freezer will keep food safe for 48 hours (24 hours if half-full) without power
   outcome: match
```

## Changes made by the coordinator after the writing pass
- Added the medical disclaimer line to hazard-thunderstorm-and-lightning.md and hazard-nuclear-radiological-decontamination-and-potassium-iodide.md (they contain first-aid or medication content).

## Items a qualified human should review before release
- Burn cooling: the FEMA CERT manual says cool water for "not more than one minute"; reported as stated, but shorter than much civilian guidance.
- Water disinfection: EPA, CDC, Ready.gov and FDA bleach amounts differ and all are shown; EPA's "5,000 feet (1,000 meters)" altitude figure is internally inconsistent and quoted verbatim.
- Iodine for water: EPA lists it, Ready.gov says not to use it.
- Refrigerated food: 4 hours (FDA, CDC) versus two hours (Ready.gov). Flood clean-up bleach dilutions differ between CDC and FDA pages and between files.
- Anaphylaxis: three points come from CDC guidance written for clinicians (thigh injection site, repeat in 5 to 15 minutes, lying with legs raised).
- Poisoning first-aid steps are generalised from EPA pesticide guidance and the NIOSH Pocket Guide.
- Heat stroke: "Do NOT give fluids" follows NWS; NIOSH is silent.
- Stroke treatment window: 3 hours (CDC) versus 4 hours (MedlinePlus).
- Severe bleeding: the CERT manual is inconsistent about replacing or layering soaked dressings; both are reported.
- Shock: no leg-elevation or fluids advice because the sources give none.
- Marine distress signals and US Coast Guard phone numbers (from a 2023 guide) are US-specific and may be out of date.
- A few sentences are editorial reconciliations of differing sources (for example "the longer boil satisfies both", "the two-hour figure is the stricter one", "the more cautious choice is to use another source") and the write-down template in practical-emergency-numbers.md is unsourced by design.
- Several files exceed 1,200 words when the Sources list is counted (largest: practical-generators-stoves-candles.md); their body text is under 1,200.
- Earthquake: USGS allows moving to a hallway or inside wall while CDC says not to run to other rooms; the file follows CDC/Ready.gov.


# Round 2 (version 0.2.0)

Work dates: 2026-11-14 (first round-2 writing pass, interrupted) and 2026-11-15 (audit, completion, second pass). Pages fetched on 2026-11-15 carry that retrieval date in the Sources lists. All pages were downloaded as raw text with a generic User-Agent (curl via a small fetch script). WebFetch was tried once (energy.gov, fs.usda.gov) and failed; no figure in this round comes from a summarising tool.

## Round 2: totals

- English pack: 103 topic files plus 1 skill file (skills/offgrid-power-helper.md), about 109,000 words of body text, 426 distinct source URLs (pack.json "sources"), 9 SVG diagrams, 0 raster images, emergency-numbers.json (235 countries and territories) and emergency-radio.json (6 countries).
- Spanish pack (emergency-es): 62 topic files plus the skill file, about 76,800 words, 332 source URLs, 9 SVG diagrams (Spanish labels). 41 English files are not yet translated (listed below).

## Round 2: audit of the interrupted pass

The previous agent's notes (per-file sources and verbatim quotes for every recorded figure) covered 80 of the 96 English files it left. The 16 files without notes were audited this round:

- first-aid-choking-adults.md; practical-navigation-direction-at-night-stars-and-moon.md, -from-sun-and-shadows.md, -with-a-watch.md, -distance-and-terrain.md, -route-finding-techniques.md; practical-signalling-body-signals-to-aircraft.md; regional-chagas-basics.md, regional-cholera-and-diarrhoeal-disease.md, regional-dengue-zika-chikungunya.md, regional-hantavirus.md, regional-leptospirosis-after-floods.md, regional-safe-water-after-floods.md, regional-scorpion-stings.md, regional-snake-bites.md, regional-spider-bites.md.
- Structure: all have `# Title`, a Scope line, `## Sources` with retrieval dates and inline markers; every medical file has the disclaimer. One fix: in regional-leptospirosis-after-floods.md the four mud-cleaning steps had no inline marker; [2] was added (the figures 2.5%, 20 litres, 400 mL and 15 minutes were confirmed on the re-fetched Ministério da Saúde page).
- Figures: every number in these 16 files was checked automatically against the re-fetched text of the sources cited on the same line (decimal comma and point both accepted). All numbers were found except step numbers, the authors' metric conversions (listed in the notes), and two items checked by reading: the 1.8 m x 0.6 m panel size (Army TC 3-21.60 says "at least six feet long and two feet wide") and the 2.4 m Transport Canada symbol length ("at least 8 ft in length"). Both correct. These files have no per-figure quote records, so a reviewer should read them with their sources (see the review list).

## Round 2: licence findings (changes made)

- Government of Canada: the round-2 pass labelled canada.ca, travel.gc.ca, parks.canada.ca, tc.canada.ca and natural-resources.canada.ca sources "Open Government Licence – Canada". The sites' own terms (canada.ca/en/transparency/terms.html; natural-resources.canada.ca/corporate/terms-conditions) were read on 2026-11-15: they allow non-commercial reproduction with attribution, require permission for commercial redistribution, and Natural Resources Canada asks that reproductions not be altered. No OGL-Canada statement was found. All 47 attribution sentences (39 English, 8 Spanish) were replaced with: "Government of Canada material, cited with attribution under the Government of Canada non-commercial reproduction terms (no Open Government Licence – Canada statement was found on the site; reuse for commercial distribution needs permission)." A human must decide whether this material can stay if OpenCores is distributed commercially.
- argentina.gob.ar: CC BY 4.0 (evidence recorded in round 2: "El Administrador licencia todos sus contenidos bajo la licencia Creative Commons Atribución 4.0 Internacional ... excepto cuando se declare lo contrario"). SINAGIR pages adapted on that basis.
- smn.gob.ar blocks the fetcher (403); not used. senapred.cl, subtel.gob.cl, gob.mx, boletinoficial.gob.ar, gov.br: no reuse licence confirmed; used for short facts with citation only.
- CATSA (catsa-acsta.gc.ca): its notice permits non-commercial reproduction with attribution; used for one formula and example.
- European Commission page: Commission reuse policy (CC BY 4.0).

## Round 2: new files written on 2026-11-15

| File | Sources | Figures recorded with verbatim quotes |
|---|---|---|
| regional-argentina-weather-hazards.md | 10 SINAGIR pages (CC BY 4.0) | 10 |
| regional-latin-america-earthquake-volcano-tsunami-aluvion-wildfire.md | SINAGIR (4), SENAPRED (2), CENAPRED (1) | 12 |
| practical-emergency-radio-receiving-alerts.md | NWS, Ready.gov, FEMA, GOV.UK (3), Canada, gov.br, SUBTEL, SINAGIR, Boletín Oficial | 10 |
| practical-emergency-radio-two-way.md | eCFR 47 CFR Parts 80, 95, 97; USCG NAVCEN; Boletín Oficial; SUBTEL | 12 |
| practical-offgrid-power-12v-system.md | NRCan PV buyer's guide, EIA, 33 CFR 183 (eCFR), CPSC, Canada | 7 |
| practical-offgrid-power-battery-safety.md | OSHA, NRCan, USFA, Ready.gov, NWS, CDC | 7 |
| practical-offgrid-power-laptop-and-phone.md | EIA (3), CATSA, NRCan, European Commission, Ready.gov (2), Canada, UK | 10 |
| skills/offgrid-power-helper.md | uses the three off-grid files | (formulas repeated from those files) |
| emergency-radio.json | sources listed per country | US, GB, CL, BR, AR, CA |

Each new figure was read in the first download (2026-11-15) and confirmed in a second, separate download the same day (see "Second pass" below).

Points left out for lack of a fetchable official source (new files): order of connecting and disconnecting battery, charge controller and panel (a US Forest Service guide exists but fs.usda.gov returned 403 to curl and WebFetch); energy.gov pages (404 to the fetcher); FAA/PHMSA battery pages (403); EU Directive 2022/2380 text (EUR-Lex returned 202/no content); national broadcasters' frequencies for any country; Canada's Alert Ready and Weatheradio details; Mexico's seismic alert (SASMEX) receivers; amateur-licence rules outside the US (ENACOM page did not load the licensing content); sudestada; huaicos (INDECI); Colombia (UNGRD), Peru (INDECI), Uruguay (SINAE) hazard advice; SEGEMAR volcanic alert colours (image only on the SINAGIR page).

Calculations: the off-grid laptop file and the skill contain arithmetic. Formulas are sourced (EIA, CATSA, NRCan); the device ratings in the examples are invented and labelled "CALCULATION"/"example values". Arithmetic re-checked: 3.7 x 20 = 74 Wh; 74/30 = 2.47 h; 74 x 0.90/30 = 2.22 h; 150/(4 x 0.77) = 48.7 W; x1.15 = 56.0; x1.25 = 60.9; 150 x 2/(12 x 0.42) = 59.5 Ah; NRCan's own example 354/(3.9 x 0.77) = 117.9 W (guide prints 118 W).
Conversions added this round: 7 inches -> about 18 cm; 72 inches -> about 1.8 m; 5-10 miles -> about 8-16 km; 20 miles -> about 32 km; 1 inch vent stated by NRCan as 2.5 cm (source figure, not a conversion); 32 F/105 F and 0 C/40 C both given by USFA.

## Round 2: second pass (re-fetch) results

1. All 387 source URLs cited in the English pack on 2026-11-15 morning, plus 432 per-country URLs behind the emergency-numbers files and 50 URLs behind the new files, were downloaded again into a fresh folder on 2026-11-15. 385 of 387 returned 200; the two 404s are the "COUNTRY" pattern URLs in the numbers files (templates, not pages). Kiribati (travel.gc.ca) failed once (network) and loaded on retry.
2. Every recorded figure (the previous agent's round-1, round-2 and round-3 notes plus this round's) was checked: is the verbatim source quote present on the re-fetched page, and is the figure text present in the pack file? 1,938 records: 1,928 passed; 10 are stale records whose text is no longer in the pack (Ship Captain's Medical Guide points removed from first-aid-shock.md; five choking cross-check items that moved from first-aid-choking.md to first-aid-choking-adults.md, where the same quotes are present). 0 quotes missing from their pages.
3. Number scan of every English file (except the six emergency-numbers files, which are fully covered by quote records): 2,863 numbers checked against the cited sources' re-fetched text; 119 not found verbatim, all reviewed: they are authors' metric conversions, "911" in US-context sentences, step numbers, dates, or the labelled calculations above. No wrong figure was found.

Per-file quote recheck (records / passed / stale):

| File | Records | Passed | Stale |
|---|---|---|---|
| first-aid-allergic-reaction-anaphylaxis.md | 16 | 16 | 0 |
| first-aid-burns.md | 16 | 16 | 0 |
| first-aid-carbon-monoxide-poisoning.md | 7 | 7 | 0 |
| first-aid-choking.md | 22 | 16 | 6 |
| first-aid-cpr-children-and-infants.md | 19 | 19 | 0 |
| first-aid-cpr.md | 11 | 11 | 0 |
| first-aid-dehydration-and-oral-rehydration.md | 7 | 7 | 0 |
| first-aid-fractures-and-sprains.md | 7 | 7 | 0 |
| first-aid-heat-cramps-fainting-rash.md | 5 | 5 | 0 |
| first-aid-heat-illness.md | 17 | 17 | 0 |
| first-aid-hypothermia-and-frostbite.md | 9 | 9 | 0 |
| first-aid-oral-rehydration-solution-home-made.md | 12 | 12 | 0 |
| first-aid-poisoning.md | 14 | 14 | 0 |
| first-aid-seizures.md | 6 | 6 | 0 |
| first-aid-severe-bleeding.md | 18 | 18 | 0 |
| first-aid-shock.md | 12 | 8 | 4 |
| first-aid-stroke-and-heart-attack-signs.md | 15 | 15 | 0 |
| first-aid-wounds-and-infection-signs.md | 6 | 6 | 0 |
| hazard-chemical-emergency-shelter-in-place.md | 8 | 8 | 0 |
| hazard-earthquake.md | 8 | 8 | 0 |
| hazard-extreme-heat.md | 8 | 8 | 0 |
| hazard-flood.md | 8 | 8 | 0 |
| hazard-hurricane-tropical-storm.md | 8 | 8 | 0 |
| hazard-landslide.md | 6 | 6 | 0 |
| hazard-nuclear-radiological-decontamination-and-potassium-iodide.md | 8 | 8 | 0 |
| hazard-nuclear-radiological-emergency.md | 6 | 6 | 0 |
| hazard-nuclear-radiological-potassium-iodide.md | 35 | 35 | 0 |
| hazard-pandemic-hand-hygiene-and-cleaning.md | 6 | 6 | 0 |
| hazard-pandemic-infectious-disease.md | 6 | 6 | 0 |
| hazard-power-outage.md | 8 | 8 | 0 |
| hazard-thunderstorm-and-lightning.md | 8 | 8 | 0 |
| hazard-tornado.md | 8 | 8 | 0 |
| hazard-tsunami.md | 7 | 7 | 0 |
| hazard-volcanic-ash.md | 8 | 8 | 0 |
| hazard-wildfire-and-smoke.md | 8 | 8 | 0 |
| hazard-winter-storm-and-extreme-cold.md | 8 | 8 | 0 |
| practical-calling-emergency-services-text.md | 20 | 20 | 0 |
| practical-calling-emergency-services.md | 17 | 17 | 0 |
| practical-children-coping-after-disaster.md | 5 | 5 | 0 |
| practical-children-in-emergencies.md | 9 | 9 | 0 |
| practical-emergency-numbers-africa-central-east-south.md | 131 | 131 | 0 |
| practical-emergency-numbers-africa-north-west.md | 98 | 98 | 0 |
| practical-emergency-numbers-americas.md | 192 | 192 | 0 |
| practical-emergency-numbers-asia-pacific.md | 210 | 210 | 0 |
| practical-emergency-numbers-europe.md | 187 | 187 | 0 |
| practical-emergency-numbers-middle-east.md | 47 | 47 | 0 |
| practical-emergency-numbers.md | 27 | 27 | 0 |
| practical-emergency-radio-receiving-alerts.md | 10 | 10 | 0 |
| practical-emergency-radio-two-way.md | 12 | 12 | 0 |
| practical-food-keep-or-discard-after-outage.md | 64 | 64 | 0 |
| practical-food-safe-cooking-temperatures.md | 39 | 39 | 0 |
| practical-food-safety-after-flood-or-outage.md | 22 | 22 | 0 |
| practical-generators-stoves-candles.md | 8 | 8 | 0 |
| practical-lost-what-to-do.md | 15 | 15 | 0 |
| practical-mental-health-and-coping.md | 8 | 8 | 0 |
| practical-navigation-map-and-compass.md | 18 | 18 | 0 |
| practical-navigation-without-a-compass.md | 13 | 13 | 0 |
| practical-offgrid-power-12v-system.md | 7 | 7 | 0 |
| practical-offgrid-power-battery-safety.md | 7 | 7 | 0 |
| practical-offgrid-power-laptop-and-phone.md | 10 | 10 | 0 |
| practical-older-adults-in-emergencies.md | 7 | 7 | 0 |
| practical-people-with-disabilities-emergency-kit.md | 6 | 6 | 0 |
| practical-people-with-disabilities-in-emergencies.md | 7 | 7 | 0 |
| practical-pets-health-and-after-disaster.md | 6 | 6 | 0 |
| practical-pets-in-emergencies.md | 6 | 6 | 0 |
| practical-sanitation-and-waste.md | 7 | 7 | 0 |
| practical-sanitation-emergency-toilets.md | 24 | 24 | 0 |
| practical-sanitation-hygiene-with-little-water.md | 26 | 26 | 0 |
| practical-sanitation-latrines-and-waste-disposal.md | 30 | 30 | 0 |
| practical-shelter-and-staying-warm.md | 7 | 7 | 0 |
| practical-signalling-and-navigation.md | 9 | 9 | 0 |
| practical-signalling-distress-equipment-on-water.md | 6 | 6 | 0 |
| practical-signalling-distress-on-water.md | 8 | 8 | 0 |
| practical-signalling-ground-to-air.md | 25 | 25 | 0 |
| practical-signalling-mirror-whistle-light.md | 15 | 15 | 0 |
| prep-emergency-kit.md | 6 | 6 | 0 |
| prep-family-communication-plan.md | 6 | 6 | 0 |
| prep-food-storage.md | 7 | 7 | 0 |
| prep-water-storage.md | 14 | 14 | 0 |
| regional-argentina-agencies-and-alert-system.md | 24 | 24 | 0 |
| regional-argentina-emergency-numbers.md | 29 | 29 | 0 |
| regional-argentina-gas-heaters-and-carbon-monoxide.md | 24 | 24 | 0 |
| regional-argentina-home-preparedness.md | 14 | 14 | 0 |
| regional-argentina-weather-hazards.md | 10 | 10 | 0 |
| regional-latin-america-earthquake-volcano-tsunami-aluvion-wildfire.md | 12 | 12 | 0 |
| water-disinfecting-with-bleach-amounts-by-agency.md | 34 | 34 | 0 |
| water-making-water-safe.md | 12 | 12 | 0 |

## Round 2: Spanish edition, figure-by-figure comparison

Method: for each Spanish file, the numbers in each `##` section (body only; Sources excluded; thousands separators removed; image paths and URLs ignored) were compared as a multiset with the same section of the English file. Result: 63 of 63 files identical in section count and figures (2,104 numbers compared). One Spanish note was reworded so it would not introduce numbers absent from English. The Spanish laptop file writes thousands without a comma (20 000) to avoid confusion with the decimal comma; the digits are the same.

| File | Sections EN | Sections ES | Numbers compared | Result |
|---|---|---|---|---|
| first-aid-allergic-reaction-anaphylaxis.md | 8 | 8 | 33 | identical |
| first-aid-burns.md | 10 | 10 | 29 | identical |
| first-aid-carbon-monoxide-poisoning.md | 9 | 9 | 19 | identical |
| first-aid-choking-adults.md | 8 | 8 | 38 | identical |
| first-aid-choking.md | 10 | 10 | 38 | identical |
| first-aid-cpr-children-and-infants.md | 11 | 11 | 74 | identical |
| first-aid-cpr.md | 13 | 13 | 61 | identical |
| first-aid-dehydration-and-oral-rehydration.md | 10 | 10 | 12 | identical |
| first-aid-fractures-and-sprains.md | 9 | 9 | 21 | identical |
| first-aid-heat-cramps-fainting-rash.md | 6 | 6 | 18 | identical |
| first-aid-heat-illness.md | 9 | 9 | 41 | identical |
| first-aid-hypothermia-and-frostbite.md | 9 | 9 | 24 | identical |
| first-aid-oral-rehydration-solution-home-made.md | 8 | 8 | 27 | identical |
| first-aid-poisoning.md | 10 | 10 | 38 | identical |
| first-aid-seizures.md | 9 | 9 | 26 | identical |
| first-aid-severe-bleeding.md | 9 | 9 | 16 | identical |
| first-aid-shock.md | 9 | 9 | 33 | identical |
| first-aid-stroke-and-heart-attack-signs.md | 12 | 12 | 29 | identical |
| first-aid-wounds-and-infection-signs.md | 10 | 10 | 10 | identical |
| hazard-chemical-emergency-shelter-in-place.md | 8 | 8 | 49 | identical |
| hazard-earthquake.md | 10 | 10 | 12 | identical |
| hazard-extreme-heat.md | 10 | 10 | 30 | identical |
| hazard-flood.md | 8 | 8 | 20 | identical |
| hazard-hurricane-tropical-storm.md | 9 | 9 | 28 | identical |
| hazard-landslide.md | 7 | 7 | 29 | identical |
| hazard-nuclear-radiological-decontamination-and-potassium-iodide.md | 4 | 4 | 15 | identical |
| hazard-nuclear-radiological-emergency.md | 6 | 6 | 13 | identical |
| hazard-nuclear-radiological-potassium-iodide.md | 8 | 8 | 87 | identical |
| hazard-pandemic-hand-hygiene-and-cleaning.md | 5 | 5 | 22 | identical |
| hazard-pandemic-infectious-disease.md | 7 | 7 | 20 | identical |
| hazard-power-outage.md | 10 | 10 | 41 | identical |
| hazard-thunderstorm-and-lightning.md | 10 | 10 | 28 | identical |
| hazard-tornado.md | 8 | 8 | 11 | identical |
| hazard-tsunami.md | 8 | 8 | 33 | identical |
| hazard-volcanic-ash.md | 8 | 8 | 23 | identical |
| hazard-wildfire-and-smoke.md | 10 | 10 | 30 | identical |
| hazard-winter-storm-and-extreme-cold.md | 9 | 9 | 32 | identical |
| practical-emergency-radio-receiving-alerts.md | 7 | 7 | 24 | identical |
| practical-emergency-radio-two-way.md | 8 | 8 | 45 | identical |
| practical-offgrid-power-12v-system.md | 7 | 7 | 55 | identical |
| practical-offgrid-power-battery-safety.md | 4 | 4 | 25 | identical |
| practical-offgrid-power-laptop-and-phone.md | 8 | 8 | 84 | identical |
| prep-emergency-kit.md | 9 | 9 | 12 | identical |
| prep-family-communication-plan.md | 9 | 9 | 7 | identical |
| prep-food-storage.md | 8 | 8 | 21 | identical |
| prep-water-storage.md | 11 | 11 | 40 | identical |
| regional-argentina-agencies-and-alert-system.md | 7 | 7 | 26 | identical |
| regional-argentina-emergency-numbers.md | 8 | 8 | 65 | identical |
| regional-argentina-gas-heaters-and-carbon-monoxide.md | 8 | 8 | 33 | identical |
| regional-argentina-home-preparedness.md | 7 | 7 | 17 | identical |
| regional-argentina-weather-hazards.md | 8 | 8 | 61 | identical |
| regional-chagas-basics.md | 9 | 9 | 16 | identical |
| regional-cholera-and-diarrhoeal-disease.md | 10 | 10 | 33 | identical |
| regional-dengue-zika-chikungunya.md | 10 | 10 | 46 | identical |
| regional-hantavirus.md | 9 | 9 | 53 | identical |
| regional-latin-america-earthquake-volcano-tsunami-aluvion-wildfire.md | 7 | 7 | 45 | identical |
| regional-leptospirosis-after-floods.md | 9 | 9 | 26 | identical |
| regional-safe-water-after-floods.md | 8 | 8 | 105 | identical |
| regional-scorpion-stings.md | 10 | 10 | 15 | identical |
| regional-snake-bites.md | 9 | 9 | 27 | identical |
| regional-spider-bites.md | 9 | 9 | 40 | identical |
| water-making-water-safe.md | 8 | 8 | 36 | identical |
| skills/offgrid-power-helper.md | 5 | 5 | 37 | identical |

Not yet translated (41 English files): practical-calling-emergency-services*.md (2), practical-children-*.md (2), practical-emergency-numbers*.md (7), practical-food-*.md (3), practical-generators-stoves-candles.md, practical-lost-what-to-do.md, practical-mental-health-and-coping.md, practical-navigation-*.md (7), practical-older-adults-in-emergencies.md, practical-people-with-disabilities-*.md (2), practical-pets-*.md (2), practical-sanitation-*.md (4), practical-shelter-and-staying-warm.md, practical-signalling-*.md (6), water-disinfecting-with-bleach-amounts-by-agency.md.

## Round 2: items a qualified human must review before release

1. Licences: Government of Canada material (now labelled as non-commercial terms) and Natural Resources Canada's "no alteration" condition; decide whether OpenCores' distribution model allows it. Confirm the NHS/GOV.UK OGL and argentina.gob.ar CC BY statements still apply.
2. Potassium iodide dose table (hazard-nuclear-radiological-potassium-iodide.md): 35 recorded figures passed both fetches; a pharmacist or physician should still compare every cell with the current FDA and CDC pages.
3. Choking and infant/child CPR (first-aid-choking.md, first-aid-choking-adults.md, first-aid-cpr-children-and-infants.md): steps come from a 2026 US Army manual and UK NHS pages; the Army manual differs from civilian courses (finger sweep, thrust counts). A first-aid trainer should review.
4. The 16 files audited without quote records (list above), especially the regional bite and sting files (snake, scorpion, spider): each "do / do not" should be read against the Argentine, Brazilian and Mexican ministry pages.
5. Off-grid power: wire and fuse figures are from a US Coast Guard rule for boats, presented "for comparison only"; an electrician should confirm the wording and decide whether a local code table should replace it. The connection order is deliberately not given.
6. Mexico SIAT-CT table (regional-latin-america-earthquake-volcano-tsunami-aluvion-wildfire.md) was read from a graphic's extracted text; confirm with CENAPRED.
7. Argentina AlertAR: status (approved and funded in November 2025) may have changed; check before release.
8. Emergency numbers (emergency-numbers.json and the regional files): numbers come from UK and Canadian travel advice pages; local confirmation is advised, especially where the two sources differ.
9. Editorial sentences marked as such (backfeeding rule extended to inverters; listening plan; car-battery advice) should be accepted or removed by a reviewer.
10. Spanish edition: a native es-419 reviewer should read the 63 Spanish files; the SMN level names in the alert-colour diagram keep the official "vos" wording ("Informate", "Preparate", "Seguí instrucciones").


# Round 3 (version 0.3.0)

Work date: 2026-11-15. All pages were downloaded as raw text with a plain generic client (curl with gzip decoding; PDFs through pdftotext). Where a site refused automated requests, no workaround was attempted; the Internet Archive's public copy of the same official page was used instead when one existed, and this is stated in the file's Sources entry with the snapshot date. A web search tool was used only to find page addresses; no figure comes from a search summary. Figures and quotes were taken from the downloaded text. Every new quote was checked on a first download and again on a second, separate download into a fresh folder the same day.

## Round 3: owner's decisions applied

1. Disclaimer: the owner's text was added directly under the scope line of all 105 content files (104 topic files and the skill); medical files keep their medical line after it; the three off-grid power files, the generators file and the skill add the electrical warning. `DISCLAIMER.md` was written; README.md points to it; pack.json has `"disclaimer": "DISCLAIMER.md"` and a one-sentence `"notice"`.
2. Removal rule ("when in doubt, remove"), with what was removed and why:
   - Potassium iodide: dose table and all doses removed from hazard-nuclear-radiological-potassium-iodide.md (and the pointer in the decontamination file). Kept: what KI is for, that officials decide who takes it and when, who should not take it, side effects, and "follow the official instructions and the product label" with the FDA and CDC links. (The table had first been re-verified cell by cell, see below, before removal.)
   - Other doses: paracetamol 500 mg (Peru, dengue file) removed; ORS drinking amounts by age (WHO figures via a Canadian page) removed.
   - Military-only steps not corroborated by a civilian public source: adult chest thrusts for pregnant or obese people, the Army unresponsive-choking sequence (6 to 10 thrusts, finger sweeps), Army child CPR depth (one-third to one-half) and finger technique, Army CPR comparison lines, shock leg-raising on a box, salt/sugar solution, "no food or drink" and extra symptoms. All armypubs sources were removed from the medical files (they remain only in navigation and signalling files, which are not medical).
   - Clinician-only guidance: CDC immunization-provider points in the anaphylaxis file (thigh injection site, repeat in 5 to 15 minutes, "no absolute contraindications", "hives not always present"); the position step now cites the NHS public page. Chile's clinician guide step "take the spider in a closed container with moist cotton" removed (no second source).
   - Wiring: the US Coast Guard boat wire-size table and the 7 in / 72 in fuse distances removed (not land-based). Only land-based guidance remains (Sri Lanka/USAID guideline: fuse on battery positive, DC-rated, at least 1.25 x battery voltage, interrupting rating above battery short-circuit current, rated below the cable; battery isolator; fuses on all loads; qualified installer). No household mains instruction exists in the pack.
   - Radio: the two-way file now states that the distress exception and the GMRS licensee's emergency permission do not allow transmitting without a licence at other times. Receiving, licence-free radios, distress procedures as the sources state them, and sourced frequencies are kept.

## Round 3: task results

A. Connection order (done). Source used: USDA Forest Service National Greening Fire Team, "Field Guide – Setting Up a Basic Solar System" (2023): controller to battery FIRST, "DO NOT connect to the solar panels until AFTER the batteries have been connected", then panels, then inverter. fs.usda.gov returned 403; the PDF was read from the Internet Archive snapshot of 8 February 2025. Disconnection order: Sri Lanka Sustainable Energy Authority guideline prepared by USAID's Sri Lanka Energy Program (loads off, AC side, PV isolators, inverter, battery isolator last; start-up in reverse). Tried and not usable: energy.gov (404 in round 2), Sandia SAND87-7023 (OSTI catalogue record only), NREL (test procedures only), energia.gob.cl operation and maintenance guide (403; no archive copy), Santa Fe province module 4 (500 live; archive copy read; no order given), PERMER manuals (none found on official hosts), Peace Corps / USAID manuals (none found other than the Sri Lanka guideline), Rwanda TVET module (login page). The 12 V file and `images/offgrid-12v-system.svg` were updated; the diagram now numbers the order and keeps labels clear of lines (checked by rendering).
B. Broadcasters (partly). Sourced: Argentina Radio Nacional AM 870 (Buenos Aires) and its station list without frequencies (station page /emisoras/ loads without content; WordPress API refused: "REST API restricted"); Brazil EBC (7 cities plus shortwave); Colombia RTVC (13 frequencies in 11 cities, read from the official map image; Bogotá not on it); Mexico IMER (4 stations, city not stated); Spain RNE (7 transmitters). Not found on an official page: BBC (no current bbc.co.uk page found), Ofcom, IRTP Peru (irtp.com.pe timed out; radionacional.com.pe now leads to an unrelated site; MTC resolution for Lima FM gives no frequency), Radio Uruguay (radiouruguay.uy timed out; URSEC list page has no file), Chile (no station list named by SENAPRED found), ENACOM station data (not found), other Latin American countries (not attempted for lack of time).
C. Region (partly). Done: sudestada (INA-hosted paper; SINAGIR recommendations for an SHN flood alert; SHN tide forecast page); huaicos (INDECI El Niño and 2026 heavy-rain campaign pages); SEGEMAR/OAVV colour levels (semáforo PDF); Chile's new SERNAGEOMIN 0 to 5 scale in force since 28 October 2026 (the old colour alerts are replaced; SENAPRED keeps green/yellow/red territorial alerts); Uruguay SINAE flood advice; Colombia UNGRD cyclone season. Not done: SMN (refuses automated requests), Buenos Aires City sudestada page (403; the site states CC BY 2.5 AR), CENEPRED and SENAMHI household advice (only technical reports), IDEAM, Ecuador, Bolivia, Paraguay, Central America (no page read).
D. Twin-bucket toilet (done). WREMO page (licence checked: CC BY 4.0 per wremo.nz/disclaimer, logos excluded) and Oregon Department of Emergency Management "Be 2 Weeks Ready" Activity 20 and Unit 5 (oregon.gov terms: no reuse licence; facts only). Washington: Public Health – Seattle & King County page describes a single bag-lined pail (facts only); Seattle Public Utilities trifold is a single bucket; Clallam County PDFs timed out; Cornelius and Wilsonville (Oregon) timed out. Toilet diagram redrawn.
E. Canada (done, with remaining cited facts). Replaced: 12 V, battery safety, laptop and skill (NRCan, CATSA, Canada.ca), map and compass, without-a-compass, watch and night files (NRCan), ground-to-air, mirror/whistle/light, body signals and lost (Transport Canada, Parks Canada), ORS file (travel.gc.ca, CATMAT), cooking thermometer (Health Canada), radio file (Canada.ca). Reduced to plain cited facts (no reusable equivalent found): Health Canada figures in comparison tables (cooking temperatures, danger zone, leftovers, fridge times, refreezing, bleach amounts, water per person, scrub time, heat stroke and poisoning comparison lines, ORS keeping time), the CATMAT recipe figures, two NRCan battery figures, and the Canadian numbers in emergency-numbers.json and the numbers files (11 entries rely on Canada as main source: AS, CG, GL, GM, GN, GU, MP, PR, SS, SY, VI; replacement attempts: travel.state.gov 403, 911.gov 403, smartraveller.gov.au refused the connection, US embassy page 404; UK pages re-read for GM and SS say there is no national/central number, marked as conflict). Canadian pages remain as Further reading. Removed outright: the 2007 Canadian ORS recipe, NRCan's 60° N / 2° Polaris statement, NRCan's contour and declination rules, Transport Canada's Canada-only symbols, signal-fire triangle and crash-site advice, Parks Canada lines.
F. Medical hardening (done, then reduced by the owner's removal rule). Choking and child/infant CPR now civilian first (NEAS NHS ambulance trust; Argentina Ministry of Health pages and 2025 CPR guide, CC BY 4.0; FDA; MHRA; MedlinePlus); military differences noted without steps. The NHS adult choking address now redirects to St John Ambulance (not used); NHS Wales 111 page 404. KI table re-verified against FDA (fetched today) and CDC (cdc.gov returned "Access Denied" to every request today; read from the Internet Archive copy dated 6 November 2026): all 35 cells matched, the only label difference being "Children over 1 month" (FDA) vs "Children 1 month" (CDC); the table was then removed by the owner's rule. Bites: every do/do not cross-checked against at least two official sources where they exist (table in each file; single-source items marked); NIOSH pages read from Internet Archive copies (4 to 8 November 2026) because cdc.gov refused access; Mexico's CONAPRA (Secretaría de Salud) leaflet added. Quote records below.
G. Wiring (done). Land-based Sri Lanka/USAID rules replace the boat rule; the boat table was removed. Electrician statements kept (qualified professionals for installation; any connection to fixed wiring).
H. AlertAR (done). ENACOM Resolution 960/2025 chose cell broadcast; Resolution 1387/2025 (Boletín Oficial 20 November 2025) approved and funded the project (12,000 million pesos); Licitación Pública 0003/2026 published 14 July 2026, bids opened 22 July 2026. No official source found on 2026-11-15 saying it was awarded or is operating anywhere; the pack says to treat it as not in operation. infoleg copy of Resolution 1387 returned 502.

## Round 3: terms of use per source site (checked 2026-11-15 unless stated)

| Site | Terms found | Use in the pack |
|---|---|---|
| US federal (.gov, .mil): cdc.gov, ready.gov, fema.gov, medlineplus.gov, fda.gov, epa.gov, nps.gov, usgs.gov, eia.gov, cpsc.gov, osha.gov, ecfr.gov, navcen.uscg.gov, armypubs.army.mil, fs.usda.gov, nih.gov | US government works are not copyrighted. MedlinePlus: health-topic summaries are public domain (encyclopedia articles are licensed and are not used). NWS: public domain; 17 U.S.C. 403 notice needed only for works consisting predominantly of NWS material. NASA: content generally not copyrighted; insignia and some imagery excluded. | Adapted, with attribution |
| gov.uk, assets.publishing.service.gov.uk, beready.campaign.gov.uk, nhs.uk | Open Government Licence v3.0 (nhs.uk terms re-read: OGL except third-party content) | Adapted, with OGL statement |
| argentina.gob.ar | CC BY 4.0 ("El Administrador licencia todos sus contenidos bajo ... Atribución 4.0 Internacional ... excepto cuando se declare lo contrario"), re-read today | Adapted, with attribution |
| wremo.nz | CC BY 4.0 (logos and design excluded) | Adapted, with attribution |
| commission.europa.eu / single-market-economy.ec.europa.eu | CC BY 4.0 unless otherwise indicated | Adapted, with attribution |
| Government of Canada (canada.ca, travel.gc.ca, natural-resources.canada.ca, parks.canada.ca, tc.canada.ca, catsa-acsta.gc.ca) | Non-commercial reproduction only (round 2 finding) | Short cited facts only, or Further reading |
| gov.br, bvsms.saude.gov.br, agenciagov.ebc.com.br | gov.br states CC BY-ND 3.0 (no derivatives); EBC not checked | Facts only, not adapted |
| gob.mx, birmex.gob.mx, imer.mx | gob.mx terms forbid modifying or reproducing materials for public or commercial purposes | Facts only |
| gob.pe, gub.uy, sernageomin.cl, senapred.cl, subtel.gob.cl, minsal.cl, oavv.segemar.gob.ar, hidro.gob.ar ("Todos los Derechos Reservados"), ina.gob.ar, boletinoficial.gob.ar, portal.gestiondelriesgo.gov.co, radionacional.co, radionacional.com.ar, rtve.es | No reuse licence found (gob.pe and gub.uy terms pages returned 404) | Facts only, short paraphrase |
| energy.gov.lk (Sri Lanka/USAID guideline) | No licence stated | Facts and formulas only |
| oregon.gov, kingcounty.gov, neas.nhs.uk | oregon.gov terms: no reuse grant; King County and NEAS: none found | Facts only |
| buenosaires.gob.ar | CC BY 2.5 AR stated on the site, but the page refused access (403) | Not used |
| who.int, paho.org, redcross.org, heart.org, epilepsy.com | Not official reusable sources | Further reading only |

## Round 3: second pass

180 verbatim quote records were written for this round's new or changed figures and instructions. Each quote was searched (whitespace and quotation marks normalised) in the first download and in a second, separate download into a fresh folder. Result: 177 found in the first download (the other 3 belong to two sources not downloaded in the first pass: the eCFR boat rule and the UK CMO script, which had been read in round 2), 179 of 180 found in the second download. The one quote not found ("7 inches", eCFR 33 CFR 183) belongs to the boat rule that was removed. 25 records relate to content verified and then removed by the owner's rule (KI table, Army steps, boat rule, Chile container step). Colombian frequencies were read from an image and were checked by reading the image a second time, not by text search. Arithmetic re-checked: 3.7 x 20 = 74 Wh; 74 / 30 = 2.47 h; 1.25 x 150 / 0.98 = 191.3 Wh; 191.3 / 4 = 47.8 W; (1 + 2) x 150 = 450 Wh; 450 / (12 x 0.5) = 75 Ah. Conversions added: 5–6 US gallons about 19–23 litres; 6–8 inches about 15–20 cm; 5 gallons about 19 litres; 6 ft x 2 ft about 1.8 m x 0.6 m.

Diagrams were rendered to PNG and inspected: offgrid-12v-system.svg (labels no longer overlap lines), toilet-bucket-and-latrine-distances.svg, volcano-alert-levels-argentina-chile.svg, signalling-ground-to-air-symbols.svg.

## Round 3: items a qualified human must review before release

1. Off-grid power (electrician): the connection order rests on one US Forest Service field guide (authored by a state employee, read from an archive copy) and the shutdown order on the Sri Lanka/USAID guideline, written for systems with an AC switchboard; the land-based fuse rules come from that guideline; there is no wire-size table. Confirm against local rules.
2. Choking and child/infant CPR (first-aid trainer): civilian sources differ (back blows first or not; Argentina's abdominal compressions on an unresponsive person). NEAS's page contains a contradictory line on abdominal thrusts for babies. No alternative to abdominal thrusts for pregnant people is given.
3. Bites and stings (physician or toxicologist): ice for scorpion stings (Argentina and NIOSH yes, Birmex no); ice for snake bites (NIOSH and CONAPRA no); limb position; washing (Argentina's ministry page says not to touch the wound). Single-source items are marked in each file's table.
4. Uruguay SINAE bleach figures (60 mL per litre; "5 milímetros" per litre) are quoted as published; bleach strength not stated.
5. Chile's volcano scale changed on 28 October 2026; check SENAPRED's territorial alert names and any update.
6. Radio frequencies: confirm locally; Colombian values were read from an image.
7. AlertAR: check for an award or launch after 2026-11-15.
8. Remaining Government of Canada facts (listed under E) and the 11 Canada-primary emergency-number entries: decide whether to keep them as cited facts.
9. Spanish edition: synchronise using CHANGES-round3.md.

## Round 3: quote records (file, point, URL, verbatim quote, both fetches)

| # | Pack file | Point | Source key / URL | Verbatim quote | Fetch 1 | Fetch 2 | In pack now |
|---|---|---|---|---|---|---|---|
| 1 | practical-offgrid-power-12v-system.md | 12.2 V / 13.4 V | https://web.archive.org/web/20250208230645id_/https://www.fs.usda.gov/sites/default/files/2023-10/GFT-Setting-Up-a-Solar-System.pdf | "over 12.2 Volts for Lead/Acid, 13.4 Volts minimum for LiFePO4" | found | found | kept |
| 2 | practical-offgrid-power-12v-system.md | controller to battery first | https://web.archive.org/web/20250208230645id_/https://www.fs.usda.gov/sites/default/files/2023-10/GFT-Setting-Up-a-Solar-System.pdf | "Connect the controller to the batteries FIRST. DO NOT connect" | found | found | kept |
| 3 | practical-offgrid-power-12v-system.md | panels after batteries | https://web.archive.org/web/20250208230645id_/https://www.fs.usda.gov/sites/default/files/2023-10/GFT-Setting-Up-a-Solar-System.pdf | "to the solar panels until AFTER the batteries have been" | found | found | kept |
| 4 | practical-offgrid-power-12v-system.md | panels one at a time | https://web.archive.org/web/20250208230645id_/https://www.fs.usda.gov/sites/default/files/2023-10/GFT-Setting-Up-a-Solar-System.pdf | "Connect your solar panels to the combiners one at a time." | found | found | kept |
| 5 | practical-offgrid-power-12v-system.md | shading | https://web.archive.org/web/20250208230645id_/https://www.fs.usda.gov/sites/default/files/2023-10/GFT-Setting-Up-a-Solar-System.pdf | "Any shading on a panel can drastically reduce or stop its output current." | found | found | kept |
| 6 | practical-offgrid-power-12v-system.md | shutdown order | https://www.energy.gov.lk/images/guidelines-on-design-installation-operation-and-maintenance-of-standalone-power-systems-and-power-backup-systems.pdf | "TO STARTUP FOLLOW PROCEDURE IN REVERSE" | found | found | kept |
| 7 | practical-offgrid-power-12v-system.md | battery isolator last | https://www.energy.gov.lk/images/guidelines-on-design-installation-operation-and-maintenance-of-standalone-power-systems-and-power-backup-systems.pdf | "4. TURN OFF THE BATTERY ISOLATOR" | found | found | kept |
| 8 | practical-offgrid-power-12v-system.md | 1.25 x nominal battery voltage | https://www.energy.gov.lk/images/guidelines-on-design-installation-operation-and-maintenance-of-standalone-power-systems-and-power-backup-systems.pdf | "have a voltage rating of at least 1.25 x the nominal battery voltage." | found | found | kept |
| 9 | practical-offgrid-power-12v-system.md | cable as short as possible | https://www.energy.gov.lk/images/guidelines-on-design-installation-operation-and-maintenance-of-standalone-power-systems-and-power-backup-systems.pdf | "the cable between the battery terminal and the protective device is kept as short as possible." | found | found | kept |
| 10 | practical-offgrid-power-12v-system.md | fuse below cable rating | https://www.energy.gov.lk/images/guidelines-on-design-installation-operation-and-maintenance-of-standalone-power-systems-and-power-backup-systems.pdf | "The current rating of the fuse/CB must be less than the current rating of the cable" | found | found | kept |
| 11 | practical-offgrid-power-12v-system.md | loads via DC fuses | https://www.energy.gov.lk/images/guidelines-on-design-installation-operation-and-maintenance-of-standalone-power-systems-and-power-backup-systems.pdf | "It is important to connect all loads via DC fuses." | found | found | kept |
| 12 | practical-offgrid-power-12v-system.md | qualified professionals | https://www.energy.gov.lk/images/guidelines-on-design-installation-operation-and-maintenance-of-standalone-power-systems-and-power-backup-systems.pdf | "The installation of the system shall be done by qualified professionals." | found | found | kept |
| 13 | practical-offgrid-power-12v-system.md | 7 inches | https://www.ecfr.gov/api/versioner/v1/full/2026-10-01/title-33.xml?part=183&subpart=I | "7 inches" | not fetched in pass 1 | MISSING | removed in round 3 (owner rule) |
| 14 | practical-offgrid-power-12v-system.md | 72 inches | https://www.ecfr.gov/api/versioner/v1/full/2026-10-01/title-33.xml?part=183&subpart=I | "72 inches" | not fetched in pass 1 | found | removed in round 3 (owner rule) |
| 15 | practical-offgrid-power-12v-system.md | backfeeding | https://www.cpsc.gov/s3fs-public/5123_SafetyAlert_PortableGenerators_102021.pdf | "a practice known as" | found | found | kept |
| 16 | practical-offgrid-power-12v-system.md | south / north | https://www.eia.gov/energyexplained/solar/photovoltaics-and-electricity.php | "facing directly south in the northern hemisphere—or directly north in the southern hemisphere" | found | found | kept |
| 17 | practical-offgrid-power-laptop-and-phone.md | kWh = Ah x V | https://www.energy.gov.lk/images/guidelines-on-design-installation-operation-and-maintenance-of-standalone-power-systems-and-power-backup-systems.pdf | "kWh = Ah x V" | found | found | kept |
| 18 | practical-offgrid-power-laptop-and-phone.md | 1.25 | https://www.energy.gov.lk/images/guidelines-on-design-installation-operation-and-maintenance-of-standalone-power-systems-and-power-backup-systems.pdf | "As a rule of thumb, the solar energy requirement shall be designed with an additional 25%." | found | found | kept |
| 19 | practical-offgrid-power-laptop-and-phone.md | 98% | https://www.energy.gov.lk/images/guidelines-on-design-installation-operation-and-maintenance-of-standalone-power-systems-and-power-backup-systems.pdf | "For MPPT charge controllers, this can be taken at around 98%." | found | found | kept |
| 20 | practical-offgrid-power-laptop-and-phone.md | 4 hours | https://www.energy.gov.lk/images/guidelines-on-design-installation-operation-and-maintenance-of-standalone-power-systems-and-power-backup-systems.pdf | "4 hours x Psolar" | found | found | kept |
| 21 | practical-offgrid-power-battery-safety.md | deep cycle solar batteries | https://www.energy.gov.lk/images/guidelines-on-design-installation-operation-and-maintenance-of-standalone-power-systems-and-power-backup-systems.pdf | "battery for energy storage systems is called deep cycle solar batteries" | found | found | kept |
| 22 | practical-offgrid-power-battery-safety.md | clean water acid spills | https://www.energy.gov.lk/images/guidelines-on-design-installation-operation-and-maintenance-of-standalone-power-systems-and-power-backup-systems.pdf | "A readily accessible source of clean water shall be available for use in case of battery acid spills." | found | found | kept |
| 23 | practical-sanitation-emergency-toilets.md | 15-20 litre buckets | https://www.wremo.nz/get-ready/home-ready/emergency-toilets | "Two sturdy 15 – 20-litre buckets with lids" | found | found | kept |
| 24 | practical-sanitation-emergency-toilets.md | 2-3 cm water | https://www.wremo.nz/get-ready/home-ready/emergency-toilets | "Add 2-3cms of water to the bottom of your clean and empty bucket." | found | found | kept |
| 25 | practical-sanitation-emergency-toilets.md | every three days | https://www.wremo.nz/get-ready/home-ready/emergency-toilets | "Bucket 2 will need to be emptied at least every three days." | found | found | kept |
| 26 | practical-sanitation-emergency-toilets.md | 50 cm hole | https://www.wremo.nz/get-ready/home-ready/emergency-toilets | "Empty into a 50cm hole in the ground." | found | found | kept |
| 27 | practical-sanitation-emergency-toilets.md | dilute wee daily | https://www.wremo.nz/get-ready/home-ready/emergency-toilets | "At the end of each day, dilute your wee with additional water" | found | found | kept |
| 28 | practical-sanitation-emergency-toilets.md | CC BY 4.0 | https://www.wremo.nz/disclaimer | "this copyright material is licensed for re-use under a Creative Commons Attribution 4.0 International Licence" | found | found | kept |
| 29 | practical-sanitation-emergency-toilets.md | 5- or 6-gallon | https://www.oregon.gov/oem/Documents/B2WR-Activities-19-21-EN.pdf | "Two sturdy plastic 5- or 6-gallon buckets." | found | found | kept |
| 30 | practical-sanitation-emergency-toilets.md | half a cup carbon | https://www.oregon.gov/oem/Documents/B2WR-Activities-19-21-EN.pdf | "sprinkle half a cup of carbon material on top of the poo" | found | found | kept |
| 31 | practical-sanitation-emergency-toilets.md | 6 to 8 inches | https://www.oregon.gov/oem/Documents/B2WR-Activities-19-21-EN.pdf | "Pee can be stored until" | found | found | kept |
| 32 | practical-sanitation-emergency-toilets.md | 0.9 mil | https://www.oregon.gov/oem/Documents/B2WR-Activities-19-21-EN.pdf | "(13-gallon size, 0.9 mil or thicker)" | found | found | kept |
| 33 | practical-sanitation-emergency-toilets.md | no pool noodle | https://www.oregon.gov/oem/Documents/B2WR-Activities-19-21-EN.pdf | "Do not use a pool noodle for a toilet seat." | found | found | kept |
| 34 | practical-sanitation-emergency-toilets.md | 5 gallons per person per week | https://www.oregon.gov/oem/Documents/B2WR-Unit-5-Module-EN.pdf | "Plan for 5 gallons of waste from each person each week" | found | found | kept |
| 35 | practical-sanitation-emergency-toilets.md | no more than half full | https://www.oregon.gov/oem/Documents/B2WR-Unit-5-Module-EN.pdf | "Fill the bucket no more than half full of waste." | found | found | kept |
| 36 | practical-sanitation-emergency-toilets.md | double-bag | https://www.oregon.gov/oem/Documents/B2WR-Unit-5-Module-EN.pdf | "Double-bag and store the waste separate from other garbage" | found | found | kept |
| 37 | practical-sanitation-emergency-toilets.md | two heavy-duty bags | https://kingcounty.gov/en/dept/dph/health-safety/safety-injury-prevention/emergency-preparedness/personal-preparedness/emergency-toilets | "with two heavy-duty plastic garbage bags." | found | found | kept |
| 38 | practical-emergency-radio-receiving-alerts.md | AM 870 | https://www.radionacional.com.ar/ | "AM 870" | found | found | kept |
| 39 | practical-emergency-radio-receiving-alerts.md | LRA 43 Neuquén | https://www.radionacional.com.ar/ | "LRA 43 NEUQUÉN" | found | found | kept |
| 40 | practical-emergency-radio-receiving-alerts.md | Brasília FM 96.1 AM 980 | https://agenciagov.ebc.com.br/noticias/202604/radio-nacional-estreia-programa-frequencia-nacional | "Brasília: FM 96,1 MHz e AM 980 Khz" | found | found | kept |
| 41 | practical-emergency-radio-receiving-alerts.md | Rio FM 87.1 AM 1130 | https://agenciagov.ebc.com.br/noticias/202604/radio-nacional-estreia-programa-frequencia-nacional | "Rio de Janeiro: FM 87,1 MHz e AM 1130 kHz" | found | found | kept |
| 42 | practical-emergency-radio-receiving-alerts.md | São Luís 93.7 | https://agenciagov.ebc.com.br/noticias/202604/radio-nacional-estreia-programa-frequencia-nacional | "São Luís: FM 93,7 MHz" | found | found | kept |
| 43 | practical-emergency-radio-receiving-alerts.md | Amazônia SW | https://agenciagov.ebc.com.br/noticias/202604/radio-nacional-estreia-programa-frequencia-nacional | "Amazônia: 11.780KHz e 6.180KHz OC" | found | found | kept |
| 44 | practical-emergency-radio-receiving-alerts.md | Alto Solimões 96.1 | https://agenciagov.ebc.com.br/noticias/202604/radio-nacional-estreia-programa-frequencia-nacional | "Alto Solimões: FM 96,1 MHz" | found | found | kept |
| 45 | practical-emergency-radio-receiving-alerts.md | IMER Horizonte 107.9 | https://www.imer.mx/ | "Horizonte / 107.9 FM" | found | found | kept |
| 46 | practical-emergency-radio-receiving-alerts.md | IMER Opus 94.5 | https://www.imer.mx/ | "Opus / 94.5 FM" | found | found | kept |
| 47 | practical-emergency-radio-receiving-alerts.md | IMER La B Grande 1220 | https://www.imer.mx/ | "La B Grande / 1220 AM" | found | found | kept |
| 48 | practical-emergency-radio-receiving-alerts.md | IMER Luciérnagas 1350 | https://www.imer.mx/ | "Luciérnagas 1350 / 1350 AM" | found | found | kept |
| 49 | practical-emergency-radio-receiving-alerts.md | RNE Torrespaña 88.2 | https://www.rtve.es/radio/frecuencias-rne/ | "TORRESPAÑA 88,2 MHz" | found | found | kept |
| 50 | practical-emergency-radio-receiving-alerts.md | RNE Collserola 88.3 | https://www.rtve.es/radio/frecuencias-rne/ | "COLLSEROLA 88,3 MHz" | found | found | kept |
| 51 | practical-emergency-radio-receiving-alerts.md | RNE Valencina 91.2 | https://www.rtve.es/radio/frecuencias-rne/ | "VALENCINA 91,2 MHz" | found | found | kept |
| 52 | practical-emergency-radio-receiving-alerts.md | RNE Picayo 89.8 | https://www.rtve.es/radio/frecuencias-rne/ | "PICAYO 89,8 MHz" | found | found | kept |
| 53 | practical-emergency-radio-receiving-alerts.md | RNE Archanda 100.7 | https://www.rtve.es/radio/frecuencias-rne/ | "ARCHANDA 100,7 MHz" | found | found | kept |
| 54 | practical-emergency-radio-receiving-alerts.md | RNE Torrero 104.4 | https://www.rtve.es/radio/frecuencias-rne/ | "TORRERO 104,4 MHz" | found | found | kept |
| 55 | practical-emergency-radio-receiving-alerts.md | RNE Navacerrada 104.9 | https://www.rtve.es/radio/frecuencias-rne/ | "NAVACERRADA 104,9 MHz" | found | found | kept |
| 56 | practical-emergency-radio-receiving-alerts.md | AlertAR 12,000 million | https://www.boletinoficial.gob.ar/detalleAviso/primera/334807/20251120 | "PESOS DOCE MIL MILLONES ($ 12.000.000.000.-)" | found | found | kept |
| 57 | practical-emergency-radio-receiving-alerts.md | Resolution 960/2025 | https://www.boletinoficial.gob.ar/detalleAviso/primera/334807/20251120 | "Resolución ENACOM N° 960/2025" | found | found | kept |
| 58 | practical-emergency-radio-receiving-alerts.md | tender 0003/2026 | https://www.boletinoficial.gob.ar/pdf/linkQR/VTBXdU1Bb05mYlZSbkVWUVVZR3c4dz09 | "Licitación Pública 0003/2026" | found | found | kept |
| 59 | practical-emergency-radio-receiving-alerts.md | opening 22/07/2026 | https://www.boletinoficial.gob.ar/pdf/linkQR/VTBXdU1Bb05mYlZSbkVWUVVZR3c4dz09 | "22/07/2026 11:30:00" | found | found | kept |
| 60 | practical-emergency-radio-receiving-alerts.md | published 14/07/2026 | https://www.boletinoficial.gob.ar/pdf/linkQR/VTBXdU1Bb05mYlZSbkVWUVVZR3c4dz09 | "Fecha de publicacion: 14/07/2026" | found | found | kept |
| 61 | regional-latin-america-sudestada-huaicos-volcano-alert-levels.md | sudestada definition | https://www.ina.gob.ar/ifrh-2014/Eje3/3.36.pdf | "persistentes provenientes del sector sur-sureste, de intensidad moderada a fuerte" | found | found | kept |
| 62 | regional-latin-america-sudestada-huaicos-volcano-alert-levels.md | SHN alert | https://www.argentina.gob.ar/node/239219 | "ante el alerta por crecida del Río de La Plata informado por el Servicio de Hidrografía Naval (SHN)" | found | found | kept |
| 63 | regional-latin-america-sudestada-huaicos-volcano-alert-levels.md | evacuate main switch gas | https://www.argentina.gob.ar/node/239219 | "cortar el suministro de todos los servicios desde el interruptor o llave principal y cerrar la válvula principal del gas o garrafa" | found | found | kept |
| 64 | regional-latin-america-sudestada-huaicos-volcano-alert-levels.md | huaico definition | https://www.gob.pe/institucion/indeci/campa%C3%B1as/143492-preparados-ante-el-fenomeno-el-nino | "que significa quebrada, y está referido a un aluvión de magnitud ligera a moderada" | found | found | kept |
| 65 | regional-latin-america-sudestada-huaicos-volcano-alert-levels.md | alerta vs alarma | https://www.gob.pe/institucion/indeci/campa%C3%B1as/143492-preparados-ante-el-fenomeno-el-nino | "un mensaje de alarma, nos confirma que se producirá una inundación y debes evacuar al instante" | found | found | kept |
| 66 | regional-latin-america-sudestada-huaicos-volcano-alert-levels.md | ganar altura | https://www.gob.pe/institucion/indeci/campa%C3%B1as/143492-preparados-ante-el-fenomeno-el-nino | "Es necesario ganar altura lo antes posible." | found | found | kept |
| 67 | regional-latin-america-sudestada-huaicos-volcano-alert-levels.md | OAVV red hourly | https://oavv.segemar.gob.ar/descargas/semaforo_oavv.pdf | "por hora" | found | found | kept |
| 68 | regional-latin-america-sudestada-huaicos-volcano-alert-levels.md | OAVV yellow fortnightly | https://oavv.segemar.gob.ar/descargas/semaforo_oavv.pdf | "Volcánica quincenal." | found | found | kept |
| 69 | regional-latin-america-sudestada-huaicos-volcano-alert-levels.md | OAVV green monthly | https://oavv.segemar.gob.ar/descargas/semaforo_oavv.pdf | "Volcánica mensual." | found | found | kept |
| 70 | regional-latin-america-sudestada-huaicos-volcano-alert-levels.md | OAVV orange water food | https://oavv.segemar.gob.ar/descargas/semaforo_oavv.pdf | "Tener una reserva de agua potable y alimentos no" | found | found | kept |
| 71 | regional-latin-america-sudestada-huaicos-volcano-alert-levels.md | EAV 0-5 since 28 Oct 2026 | https://www.sernageomin.cl/chile-estrena-nueva-escala-numerica-de-0-a-5-para-informar-la-actividad-volcanica/ | "Desde hoy, 28 de octubre de 2026, entra en vigencia el nuevo protocolo" | found | found | kept |
| 72 | regional-latin-america-sudestada-huaicos-volcano-alert-levels.md | EAV list | https://www.sernageomin.cl/chile-estrena-nueva-escala-numerica-de-0-a-5-para-informar-la-actividad-volcanica/ | "EAV 0 (estado base); EAV 1 (inestabilidad menor); EAV 2 (inestabilidad mayor); EAV 3 (erupción menor); EAV 4 (erupción moderada); y EAV 5 (erupción mayor)" | found | found | kept |
| 73 | regional-latin-america-sudestada-huaicos-volcano-alert-levels.md | SENAPRED green yellow red | https://www.sernageomin.cl/chile-estrena-nueva-escala-numerica-de-0-a-5-para-informar-la-actividad-volcanica/ | "alertas territoriales de protección civil (verde, amarilla y roja)" | found | found | kept |
| 74 | regional-latin-america-sudestada-huaicos-volcano-alert-levels.md | SINAE 60 mL | https://www.gub.uy/sistema-nacional-emergencias/comunicacion/noticias/informe-situacion-inundaciones-250524-18-h | "Diluir 60 mililitros de hipoclorito por litro de agua" | found | found | kept |
| 75 | regional-latin-america-sudestada-huaicos-volcano-alert-levels.md | SINAE 5 mm half hour | https://www.gub.uy/sistema-nacional-emergencias/comunicacion/noticias/informe-situacion-inundaciones-250524-18-h | "sumergirlos durante media hora en una solución con 5 milímetros de hipoclorito por litro de agua" | found | found | kept |
| 76 | regional-latin-america-sudestada-huaicos-volcano-alert-levels.md | SINAE do not cross | https://www.gub.uy/ministerio-ambiente/politicas-y-gestion/podes-hacer-vos | "No intentar cruzar por caminos, calzadas o puentes inundados aunque se conozca el lugar" | found | found | kept |
| 77 | regional-latin-america-sudestada-huaicos-volcano-alert-levels.md | cyclone season | https://portal.gestiondelriesgo.gov.co/Paginas/Slide_home/Temporada-de-ciclones-tropicales.aspx | "inicia el 1 de junio y se extiende hasta el 30 de noviembre" | found | found | kept |
| 78 | first-aid-choking-adults.md | up to 5 back blows | https://www.neas.nhs.uk/community-learning/emergency-advice/choking | "Then give up to five sharp blows between their shoulder blades with the heel of your hand." | found | found | kept |
| 79 | first-aid-choking-adults.md | up to 5 abdominal thrusts | https://www.neas.nhs.uk/community-learning/emergency-advice/choking | "Repeat this movement up to five times." | found | found | kept |
| 80 | first-aid-choking-adults.md | no abdominal thrusts pregnant | https://www.neas.nhs.uk/community-learning/emergency-advice/choking | "Do not give abdominal thrusts to babies under 1 year old or pregnant women." | found | found | kept |
| 81 | first-aid-choking-adults.md | call 999 | https://www.neas.nhs.uk/community-learning/emergency-advice/choking | "call 999 immediately and tell the operator the person is choking." | found | found | kept |
| 82 | first-aid-choking.md | five abdominal thrust babies (error) | https://www.neas.nhs.uk/community-learning/emergency-advice/choking | "Continue with five back blows and five abdominal thrust until help arrives." | found | found | kept |
| 83 | first-aid-choking-adults.md | four fingers above navel | https://www.argentina.gob.ar/salud/primerosauxilios/situaciones/atragantamiento | "cuatro dedos encima de su ombligo" | found | found | kept |
| 84 | first-aid-choking-adults.md | seated up to 5 | https://www.argentina.gob.ar/salud/primerosauxilios/situaciones/atragantamiento | "Repetí el movimiento hasta 5 veces." | found | found | kept |
| 85 | first-aid-choking-adults.md | unconscious 5 compressions | https://www.argentina.gob.ar/salud/primerosauxilios/situaciones/atragantamiento | "Hacé 5 compresiones sobre la boca del estómago." | found | found | kept |
| 86 | first-aid-choking-adults.md | three times then CPR | https://www.argentina.gob.ar/salud/primerosauxilios/situaciones/atragantamiento | "Si hiciste tres veces las 5 compresiones" | found | found | kept |
| 87 | first-aid-choking.md | no back blows partial (AR) | https://www.argentina.gob.ar/salud/primerosauxilios/situaciones/atragantamiento | "No le golpees la espalda ni le des agua" | found | found | kept |
| 88 | first-aid-choking-adults.md | 6 to 10 thrusts | https://armypubs.army.mil/epubs/DR_pubs/DR_a/ARN46159-ATP_4-02.11-000-WEB-1.pdf | "perform 6 to 10 manual (abdominal or chest) thrusts" | found | found | removed in round 3 (owner rule) |
| 89 | first-aid-choking-adults.md | five back blows (Army) | https://armypubs.army.mil/epubs/DR_pubs/DR_a/ARN46159-ATP_4-02.11-000-WEB-1.pdf | "first responders should administer five back blows" | found | found | removed in round 3 (owner rule) |
| 90 | first-aid-cpr-children-and-infants.md | infant 4 cm max (AR) | https://www.argentina.gob.ar/sites/default/files/mini-guia-reanimacion-cardiovascular-2025.pdf | "debe superar los 4 centímetros." | found | found | kept |
| 91 | first-aid-cpr-children-and-infants.md | 100 to 120 (AR) | https://www.argentina.gob.ar/sites/default/files/mini-guia-reanimacion-cardiovascular-2025.pdf | "realizar entre 100 y 120 compresiones por minuto" | found | found | kept |
| 92 | first-aid-cpr-children-and-infants.md | compressions only if no breaths (AR) | https://www.argentina.gob.ar/sites/default/files/mini-guia-reanimacion-cardiovascular-2025.pdf | "debés comenzar la RCP sólo" | found | found | kept |
| 93 | first-aid-cpr-children-and-infants.md | Army one-third to one-half | https://armypubs.army.mil/epubs/DR_pubs/DR_a/ARN46159-ATP_4-02.11-000-WEB-1.pdf | "compress the chest about one-third to one-" | found | found | removed in round 3 (owner rule) |
| 94 | first-aid-cpr-children-and-infants.md | Army two or three fingers | https://armypubs.army.mil/epubs/DR_pubs/DR_a/ARN46159-ATP_4-02.11-000-WEB-1.pdf | "For infants or children, use two or three fingers instead of the entire hand." | found | found | removed in round 3 (owner rule) |
| 95 | first-aid-cpr-children-and-infants.md | NHS 4cm baby 5cm child | https://www.nhs.uk/conditions/baby/first-aid-and-safety/first-aid/how-to-resuscitate-a-child/ | "Push down 4cm (for a baby or infant) or 5cm (a child), which is approximately one-third of the chest depth" | found | found | kept |
| 96 | first-aid-cpr-children-and-infants.md | NHS 100 to 120 | https://www.nhs.uk/conditions/baby/first-aid-and-safety/first-aid/how-to-resuscitate-a-child/ | "at a rate of about 100 to 120 compressions a minute" | found | found | kept |
| 97 | hazard-nuclear-radiological-potassium-iodide.md | FDA infants 16 mg 0.25 mL | https://www.fda.gov/drugs/bioterrorism-and-drug-preparedness/frequently-asked-questions-potassium-iodide-ki | "Infants birth through 1 month \| > 5 \| 16 \| Use KI oral solution** \| Use KI oral solution** \| 0.25 mL" | found | found | removed in round 3 (owner rule) |
| 98 | hazard-nuclear-radiological-potassium-iodide.md | FDA 1m-3y 32 mg | https://www.fda.gov/drugs/bioterrorism-and-drug-preparedness/frequently-asked-questions-potassium-iodide-ki | "month through 3 years \| > 5 \| 32 \| Use KI oral solution** \| ½ \| 0.5 mL" | found | found | removed in round 3 (owner rule) |
| 99 | hazard-nuclear-radiological-potassium-iodide.md | FDA 3-12y 65 mg | https://www.fda.gov/drugs/bioterrorism-and-drug-preparedness/frequently-asked-questions-potassium-iodide-ki | "Children over 3 years through 12 years \| > 5 \| 65 \| ½ \| 1 \| 1 mL" | found | found | removed in round 3 (owner rule) |
| 100 | hazard-nuclear-radiological-potassium-iodide.md | FDA 12-18y 65 mg | https://www.fda.gov/drugs/bioterrorism-and-drug-preparedness/frequently-asked-questions-potassium-iodide-ki | "18 years* \| > 5 \| 65 \| ½ \| 1 \| 1 mL" | found | found | removed in round 3 (owner rule) |
| 101 | hazard-nuclear-radiological-potassium-iodide.md | FDA pregnant 130 mg | https://www.fda.gov/drugs/bioterrorism-and-drug-preparedness/frequently-asked-questions-potassium-iodide-ki | "Lactating Women \| > 5 \| 130 \| 1 \| 2 \| 2 mL" | found | found | removed in round 3 (owner rule) |
| 102 | hazard-nuclear-radiological-potassium-iodide.md | FDA 18-40 130 mg | https://www.fda.gov/drugs/bioterrorism-and-drug-preparedness/frequently-asked-questions-potassium-iodide-ki | "18 through 40 years \| > 10 \| 130 \| 1 \| 2 \| 2 mL" | found | found | removed in round 3 (owner rule) |
| 103 | hazard-nuclear-radiological-potassium-iodide.md | FDA over 40 130 mg | https://www.fda.gov/drugs/bioterrorism-and-drug-preparedness/frequently-asked-questions-potassium-iodide-ki | "40 years \| > 500 \| 130 \| 1 \| 2 \| 2 mL" | found | found | removed in round 3 (owner rule) |
| 104 | hazard-nuclear-radiological-potassium-iodide.md | FDA 70 kg adult dose | https://www.fda.gov/drugs/bioterrorism-and-drug-preparedness/frequently-asked-questions-potassium-iodide-ki | "Adolescents approaching adult size (> 150 lbs or > 70 kg) should receive the full adult dose (130 mg)" | found | found | removed in round 3 (owner rule) |
| 105 | hazard-nuclear-radiological-potassium-iodide.md | FDA 3-4 hours | https://www.fda.gov/drugs/bioterrorism-and-drug-preparedness/frequently-asked-questions-potassium-iodide-ki | "KI works best if used within 3-4 hours of exposure." | found | found | kept |
| 106 | hazard-nuclear-radiological-potassium-iodide.md | CDC infants row | https://web.archive.org/web/20261106165850id_/https://www.cdc.gov/radiation-emergencies/treatment/potassium-iodide.html | "Infants birth through 1 month \| ≥ 5 \| 16 \| Use KI oral solution** \| 1/4 \| 0.25 mL" | found | found | removed in round 3 (owner rule) |
| 107 | hazard-nuclear-radiological-potassium-iodide.md | CDC 1m-3y row | https://web.archive.org/web/20261106165850id_/https://www.cdc.gov/radiation-emergencies/treatment/potassium-iodide.html | "Children 1 month through 3 years \| ≥ 5 \| 32 \| Use KI oral solution** \| 1/2 \| 0.5 mL" | found | found | removed in round 3 (owner rule) |
| 108 | hazard-nuclear-radiological-potassium-iodide.md | CDC 3-12y row | https://web.archive.org/web/20261106165850id_/https://www.cdc.gov/radiation-emergencies/treatment/potassium-iodide.html | "Children over 3 years through 12 years \| ≥ 5 \| 65 \| 1/2 \| 1 \| 1 mL" | found | found | removed in round 3 (owner rule) |
| 109 | hazard-nuclear-radiological-potassium-iodide.md | CDC 12-18 row | https://web.archive.org/web/20261106165850id_/https://www.cdc.gov/radiation-emergencies/treatment/potassium-iodide.html | "adolescents that weigh over 150 pounds should take adult dose) \| ≥ 5 \| 65 \| 1/2 \| 1 \| 1 mL" | found | found | removed in round 3 (owner rule) |
| 110 | hazard-nuclear-radiological-potassium-iodide.md | CDC 18-40 row | https://web.archive.org/web/20261106165850id_/https://www.cdc.gov/radiation-emergencies/treatment/potassium-iodide.html | "Adults over 18 through 40 years \| ≥ 10 \| 130 \| 1 \| 2 \| 2 mL" | found | found | removed in round 3 (owner rule) |
| 111 | hazard-nuclear-radiological-potassium-iodide.md | CDC pregnant row | https://web.archive.org/web/20261106165850id_/https://www.cdc.gov/radiation-emergencies/treatment/potassium-iodide.html | "Pregnant or Lactating Women \| ≥ 5 \| 130 \| 1 \| 2 \| 2 mL" | found | found | removed in round 3 (owner rule) |
| 112 | hazard-nuclear-radiological-potassium-iodide.md | CDC over 40 row | https://web.archive.org/web/20261106165850id_/https://www.cdc.gov/radiation-emergencies/treatment/potassium-iodide.html | "Adults over 40 years*** \| ≥ 500 \| 130 \| 1 \| 2 \| 2 mL" | found | found | removed in round 3 (owner rule) |
| 113 | hazard-nuclear-radiological-potassium-iodide.md | CDC 24 before 4 after | https://web.archive.org/web/20261106165850id_/https://www.cdc.gov/radiation-emergencies/treatment/potassium-iodide.html | "KI must be taken within 24 hours before or 4 hours after exposure to be most effective." | found | found | kept |
| 114 | hazard-nuclear-radiological-potassium-iodide.md | CDC 65 mg/mL dropper | https://web.archive.org/web/20261106165850id_/https://www.cdc.gov/radiation-emergencies/treatment/potassium-iodide.html | "The solution comes in a 1 oz (30 mL) bottle with a dropper marked for 1, 0.5, and 0.25 mL dosing." | found | found | removed in round 3 (owner rule) |
| 115 | hazard-nuclear-radiological-potassium-iodide.md | FDA 2001 1/8 1/4 | https://www.fda.gov/media/72510/download | "Birth through 1 month 16 1/8 1/4" | found | found | removed in round 3 (owner rule) |
| 116 | hazard-nuclear-radiological-potassium-iodide.md | FDA 2001 1/4 1/2 | https://www.fda.gov/media/72510/download | "Over 1 month through 3 years 32 1/4 1/2" | found | found | removed in round 3 (owner rule) |
| 117 | regional-snake-bites.md | AR no tourniquet | https://www.argentina.gob.ar/salud/glosario/envenenamientoserpiente | "No tocar la herida, ni apretar o realizar torniquetes." | found | found | kept |
| 118 | regional-snake-bites.md | AR keep still | https://www.argentina.gob.ar/salud/glosario/envenenamientoserpiente | "Mantener a la persona lo más quieta posible." | found | found | kept |
| 119 | regional-snake-bites.md | AR no substances alcohol medicines | https://www.argentina.gob.ar/salud/glosario/envenenamientoserpiente | "No aplicar sustancias sobre la herida ni dar alcohol o medicamentos sin indicación médica." | found | found | kept |
| 120 | regional-snake-bites.md | AR remove rings | https://www.argentina.gob.ar/salud/glosario/envenenamientoserpiente | "anillos, pulseras, cadenas, tobilleras y zapatos." | found | found | kept |
| 121 | regional-snake-bites.md | INPB wash soap water | https://www.argentina.gob.ar/salud/anlis/inpb/accidentes-con-animales-ponzonosos/primeros-auxilios | "Lavar la herida de la zona picada o mordida solo con agua y jabón." | found | found | kept |
| 122 | regional-spider-bites.md | INPB ice spiders scorpions | https://www.argentina.gob.ar/salud/anlis/inpb/accidentes-con-animales-ponzonosos/primeros-auxilios | "En el caso de picadura por arañas y o escorpiones colocar hielo." | found | found | kept |
| 123 | regional-scorpion-stings.md | INPB loosen rings | https://www.argentina.gob.ar/salud/anlis/inpb/accidentes-con-animales-ponzonosos/primeros-auxilios | "Desajustar prendas, sacar, anillos, pulseras, relojes, etc." | found | found | kept |
| 124 | regional-snake-bites.md | INPB no tourniquet | https://www.argentina.gob.ar/salud/anlis/inpb/accidentes-con-animales-ponzonosos/que-no-hacer-0 | "No realizar torniquetes." | found | found | kept |
| 125 | regional-snake-bites.md | INPB no alcohol | https://www.argentina.gob.ar/salud/anlis/inpb/accidentes-con-animales-ponzonosos/que-no-hacer-0 | "No beber bebidas alcohólicas." | found | found | kept |
| 126 | regional-snake-bites.md | INPB no cuts | https://www.argentina.gob.ar/salud/anlis/inpb/accidentes-con-animales-ponzonosos/que-no-hacer-0 | "No realizar cortes ni incisiones." | found | found | kept |
| 127 | regional-snake-bites.md | INPB no suck | https://www.argentina.gob.ar/salud/anlis/inpb/accidentes-con-animales-ponzonosos/que-no-hacer-0 | "No succionar para pretender extraer el veneno." | found | found | kept |
| 128 | regional-snake-bites.md | INPB no home remedies | https://www.argentina.gob.ar/salud/anlis/inpb/accidentes-con-animales-ponzonosos/que-no-hacer-0 | "No colocar remedios caseros." | found | found | kept |
| 129 | regional-scorpion-stings.md | AR ice while transport | https://www.argentina.gob.ar/salud/glosario/envenenamientoalacran | "Se recomienda colocar hielo en el sitio afectado para aliviar las molestias mientras se transporta a la persona." | found | found | kept |
| 130 | regional-scorpion-stings.md | AR take scorpion | https://www.argentina.gob.ar/salud/glosario/envenenamientoalacran | "En lo posible llevar el escorpión para ser identificado" | found | found | kept |
| 131 | regional-snake-bites.md | BR limb raised water | https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/a/animais-peconhentos/acidentes-ofidicos/faq | "Dê água para a vítima beber e procure manter o membro atingido em uma posição elevada em relação ao corpo." | found | found | kept |
| 132 | regional-snake-bites.md | BR no tourniquet | https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/a/animais-peconhentos/acidentes-ofidicos/faq | "Ao se amarrar ou usar torniquete" | found | found | kept |
| 133 | regional-snake-bites.md | BR no suck | https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/a/animais-peconhentos/acidentes-ofidicos/faq | "O veneno inoculado não pode ser chupado." | found | found | kept |
| 134 | regional-scorpion-stings.md | BR clean soap water | https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/a/animais-peconhentos/acidentes-por-escorpioes/faq | "Deve-se limpar o local com água e sabão" | found | found | kept |
| 135 | regional-scorpion-stings.md | BR SUS free | https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/a/animais-peconhentos/acidentes-por-escorpioes/faq | "é feito apenas na rede dos hospitais do SUS e é inteiramente gratuito" | found | found | kept |
| 136 | regional-spider-bites.md | BR limb raised rest | https://bvsms.saude.gov.br/bvs/folder/orientacoes_prevencao_acidentes_animais_peconhentos_durante_pos_periodos_enchentes.pdf | "Mantenha o acidentado em repouso, deitado e com o membro" | found | found | kept |
| 137 | regional-spider-bites.md | BR no suck no tie | https://bvsms.saude.gov.br/bvs/folder/orientacoes_prevencao_acidentes_animais_peconhentos_durante_pos_periodos_enchentes.pdf | "Não tente sugar o local com a boca para extrair o veneno ou amarrar" | found | found | kept |
| 138 | regional-snake-bites.md | NIOSH no ice | https://web.archive.org/web/20261108142232id_/https://www.cdc.gov/niosh/outdoor-workers/about/venomous-snakes.html | "Do not apply ice or immerse the wound in water." | found | found | kept |
| 139 | regional-snake-bites.md | NIOSH neutral position | https://web.archive.org/web/20261108142232id_/https://www.cdc.gov/niosh/outdoor-workers/about/venomous-snakes.html | "Lay or sit down with the bite in a neutral position of comfort." | found | found | kept |
| 140 | regional-snake-bites.md | NIOSH no tourniquet folk | https://web.archive.org/web/20261108142232id_/https://www.cdc.gov/niosh/outdoor-workers/about/venomous-snakes.html | "Do not apply a tourniquet, electric shock, or folk therapies." | found | found | kept |
| 141 | regional-snake-bites.md | NIOSH no alcohol pain relievers | https://web.archive.org/web/20261108142232id_/https://www.cdc.gov/niosh/outdoor-workers/about/venomous-snakes.html | "Do not drink alcohol as a painkiller or take pain relievers (such as, aspirin, ibuprofen, naproxen)." | found | found | kept |
| 142 | regional-snake-bites.md | NIOSH do not drive | https://web.archive.org/web/20261108142232id_/https://www.cdc.gov/niosh/outdoor-workers/about/venomous-snakes.html | "Do not drive yourself to the hospital" | found | found | kept |
| 143 | regional-scorpion-stings.md | NIOSH ice not submerge | https://web.archive.org/web/20261104155046id_/https://www.cdc.gov/niosh/outdoor-workers/about/insects-and-scorpions.html | "Apply ice, but do not submerge the affected area in ice water." | found | found | kept |
| 144 | regional-scorpion-stings.md | NIOSH no sedatives | https://web.archive.org/web/20261104155046id_/https://www.cdc.gov/niosh/outdoor-workers/about/insects-and-scorpions.html | "Do not take any sedatives." | found | found | kept |
| 145 | regional-scorpion-stings.md | NIOSH 48 hours | https://web.archive.org/web/20261104155046id_/https://www.cdc.gov/niosh/outdoor-workers/about/insects-and-scorpions.html | "These symptoms usually subside within 48 hours" | found | found | kept |
| 146 | regional-spider-bites.md | NIOSH cold cloth | https://web.archive.org/web/20261105204249id_/https://www.cdc.gov/niosh/outdoor-workers/about/venomous-spiders.html | "Apply a cloth dampened with cold water or filled with ice to the bite area to reduce swelling." | found | found | kept |
| 147 | regional-spider-bites.md | NIOSH elevate | https://web.archive.org/web/20261105204249id_/https://www.cdc.gov/niosh/outdoor-workers/about/venomous-spiders.html | "Elevate bite area if possible." | found | found | kept |
| 148 | regional-spider-bites.md | NIOSH no remove venom | https://web.archive.org/web/20261105204249id_/https://www.cdc.gov/niosh/outdoor-workers/about/venomous-spiders.html | "Do not attempt to remove venom." | found | found | kept |
| 149 | regional-scorpion-stings.md | Birmex no ice | https://birmex.gob.mx/picadura-alacran/ | "NO aplicar hielo en el sitio de la picadura" | found | found | kept |
| 150 | regional-scorpion-stings.md | Birmex no catch | https://birmex.gob.mx/picadura-alacran/ | "NO intentar atrapar al alacrán" | found | found | kept |
| 151 | regional-scorpion-stings.md | Birmex no tourniquet | https://birmex.gob.mx/picadura-alacran/ | "NO usar torniquetes" | found | found | kept |
| 152 | regional-scorpion-stings.md | Birmex no incisions suck | https://birmex.gob.mx/picadura-alacran/ | "NO realizar incisiones en el sitio de la picadura y no succionar el veneno" | found | found | kept |
| 153 | regional-scorpion-stings.md | Birmex no alcohol | https://birmex.gob.mx/picadura-alacran/ | "NO suministrar bebidas alcohólicas al paciente" | found | found | kept |
| 154 | regional-snake-bites.md | CONAPRA no local cold | https://www.gob.mx/cms/uploads/attachment/file/732476/LesionesFaunaNociva_compressed.pdf | "No apliques frío local" | found | found | kept |
| 155 | regional-snake-bites.md | CONAPRA rest | https://www.gob.mx/cms/uploads/attachment/file/732476/LesionesFaunaNociva_compressed.pdf | "Mantén en reposo a la persona" | found | found | kept |
| 156 | regional-snake-bites.md | CONAPRA no suck | https://www.gob.mx/cms/uploads/attachment/file/732476/LesionesFaunaNociva_compressed.pdf | "ni trate de succionar el veneno" | found | found | kept |
| 157 | regional-snake-bites.md | CONAPRA no incisions | https://www.gob.mx/cms/uploads/attachment/file/732476/LesionesFaunaNociva_compressed.pdf | "No haga incisiones en la herida" | found | found | kept |
| 158 | regional-snake-bites.md | CONAPRA no tourniquets | https://www.gob.mx/cms/uploads/attachment/file/732476/LesionesFaunaNociva_compressed.pdf | "ni apliques torniquetes" | found | found | kept |
| 159 | regional-spider-bites.md | Chile wash rest | https://www.minsal.cl/wp-content/uploads/2016/11/LOXOSCELES-FINAL.pdf | "Lavado con agua y jabón de la herida y dejar en reposo el miembro afectado." | found | found | kept |
| 160 | regional-spider-bites.md | Chile container cotton | https://www.minsal.cl/wp-content/uploads/2016/11/LOXOSCELES-FINAL.pdf | "tapa con un algodón humedecido en agua." | found | found | removed in round 3 (owner rule) |
| 161 | practical-navigation-map-and-compass.md | floating needle | https://armypubs.army.mil/epubs/DR_pubs/DR_a/pdf/web/ARN12086_ATP%203-50x21%20FINAL%20WEB%202.pdf | "the north-seeking arrow over 360° by rotating the compass, then read the desired heading" | found | found | kept |
| 162 | practical-navigation-map-and-compass.md | easterly turn left | https://armypubs.army.mil/epubs/DR_pubs/DR_a/pdf/web/ARN12086_ATP%203-50x21%20FINAL%20WEB%202.pdf | "If magnetic variation is to the east, turn the map and the compass" | found | found | kept |
| 163 | practical-navigation-map-and-compass.md | two features | https://armypubs.army.mil/epubs/DR_pubs/DR_a/pdf/web/ARN12086_ATP%203-50x21%20FINAL%20WEB%202.pdf | "This reversal may be prevented by aligning two or more map features" | found | found | kept |
| 164 | practical-navigation-map-and-compass.md | steering marks | https://armypubs.army.mil/epubs/DR_pubs/DR_a/pdf/web/ARN12086_ATP%203-50x21%20FINAL%20WEB%202.pdf | "Steering marks should never be determined from a map study." | found | found | kept |
| 165 | practical-navigation-map-and-compass.md | USGS subtract add | https://pubs.usgs.gov/fs/2001/0035/report.pdf | "If arrow is to the" | found | found | kept |
| 166 | practical-navigation-map-and-compass.md | USGS 1:50,000 500 m | https://pubs.usgs.gov/fs/2001/0035/report.pdf | "Intermediate 1:50,000 0.8 mile 500 meters" | found | found | kept |
| 167 | practical-navigation-without-a-compass.md | NH watch 1300 DST | https://armypubs.army.mil/epubs/DR_pubs/DR_a/pdf/web/ARN12086_ATP%203-50x21%20FINAL%20WEB%202.pdf | "If on daylight savings time, the north-" | found | found | kept |
| 168 | practical-navigation-without-a-compass.md | five times pointer | https://armypubs.army.mil/epubs/DR_pubs/DR_a/pdf/web/ARN12086_ATP%203-50x21%20FINAL%20WEB%202.pdf | "five times the distance between the pointer stars" | found | found | kept |
| 169 | practical-navigation-without-a-compass.md | counterclockwise | https://armypubs.army.mil/epubs/DR_pubs/DR_a/pdf/web/ARN12086_ATP%203-50x21%20FINAL%20WEB%202.pdf | "rotate counterclockwise around Polaris" | found | found | kept |
| 170 | practical-signalling-ground-to-air.md | panels six feet two feet | https://armypubs.army.mil/epubs/DR_pubs/DR_a/pdf/web/ARN2747_TC%203-21x60%20FINAL%20WEB.pdf | "least six feet long and two feet wide." | found | found | kept |
| 171 | practical-signalling-ground-to-air.md | arrow four panels | https://armypubs.army.mil/epubs/DR_pubs/DR_a/pdf/web/ARN2747_TC%203-21x60%20FINAL%20WEB.pdf | "An arrow made with not less than four panels means" | found | found | kept |
| 172 | practical-signalling-ground-to-air.md | UK high contrast | https://assets.publishing.service.gov.uk/government/uploads/system/uploads/attachment_data/file/1035412/Life_Saving_Signals.pdf | "items which have a high contrast to" | found | found | kept |
| 173 | practical-lost-what-to-do.md | stay put | https://www.nps.gov/articles/gtgemergencyplan.htm | "Stay put – Changing location will make it difficult for authorities to find you." | found | found | kept |
| 174 | practical-lost-what-to-do.md | double time uphill | https://www.nps.gov/articles/hiking-safety.htm | "plan for it to take at least double the time it took you to go downhill" | found | found | kept |
| 175 | first-aid-oral-rehydration-solution-home-made.md | UK recipe | https://www.gov.uk/government/publications/public-health-advice-from-uk-cmos-during-a-national-power-outage/water-and-sanitation-scripts-for-broadcast-media | "add 6 level teaspoons of sugar, one level teaspoon of salt and one heaped teaspoon of bicarbonate of soda to a litre of fluid" | not fetched in pass 1 | found | kept |
| 176 | first-aid-oral-rehydration-solution-home-made.md | NHS 111 bloody diarrhoea | https://www.nhs.uk/conditions/diarrhoea-and-vomiting/ | "you or your child have bloody diarrhoea or bleeding from the bottom" | found | found | kept |
| 177 | first-aid-oral-rehydration-solution-home-made.md | NHS aged 5 or over sachets | https://www.nhs.uk/conditions/diarrhoea-and-vomiting/ | "still have signs of dehydration after using oral rehydration sachets" | found | found | kept |
| 178 | first-aid-oral-rehydration-solution-home-made.md | boil water under 6 months | https://www.nhs.uk/conditions/dehydration/ | "if your baby is under 6 months, then boil the water first" | found | found | kept |
| 179 | practical-food-safe-cooking-temperatures.md | thermometer only way | https://www.fda.gov/food/buy-store-serve-safe-food/safe-food-handling | "Using a food thermometer is the only way to ensure the safety of meat, poultry, seafood, and egg products" | found | found | kept |
| 180 | practical-food-safe-cooking-temperatures.md | FSA thickest part | https://www.gov.uk/government/publications/cooking-your-food/cooking-your-food | "cut into the thickest part and check there is no pink meat left and that juices run clear" | found | found | kept |
