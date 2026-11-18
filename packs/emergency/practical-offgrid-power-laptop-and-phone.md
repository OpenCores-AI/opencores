# Off-grid power: keeping a phone and laptop running

Scope: how to keep a phone, laptop or radio charged during a long power cut: charging directly from DC versus through an inverter, reading power ratings, working out run time and the solar panel and battery needed (with worked calculations clearly marked), surge protection and saving power. For battery safety, fuses and wiring, read "Off-grid power: 12 V battery and solar basics" and "Off-grid power: battery safety and car batteries" first.

Public information compiled from the official sources cited below. It has not been reviewed by a doctor, electrician, engineer or any other licensed professional, and it may contain errors or be out of date. It is not medical, electrical, legal or professional advice. Verify it with a qualified professional and with your local authorities before relying on it. In an emergency, contact your local emergency services first. You use this information at your own risk.

Electricity and batteries can kill, burn or start fires. Do not work on mains wiring. If you are not sure, stop and ask a qualified electrician.

The formulas come from official sources: the US Energy Information Administration and a stand-alone power system guideline prepared by USAID's Sri Lanka Energy Program for the Sri Lanka Sustainable Energy Authority. The worked examples use made-up device ratings to show the arithmetic; replace them with the numbers printed on your own devices. Calculations are approximate.

## Power ratings: watts, watt-hours and amp-hours

- Power is measured in watts (W); 1 kilowatt is 1,000 W. Energy used over time is measured in watt-hours (Wh): one watt used for one hour. The EIA example: a 40 W bulb used for five hours uses 200 Wh (0.2 kWh). [1]
- A battery's energy is its capacity in amp-hours times its voltage: the guideline writes kWh = Ah × V ÷ 1000, which is the same as Wh = Ah × V. [8] A rating in milliamp-hours (mAh) is thousandths of an amp-hour, so divide by 1,000 first: Wh = V × (mAh ÷ 1000). (The mAh step is a unit conversion added by the pack.)
- A device's daily energy use is its rated wattage times the hours used per day (watts × hours = watt-hours). [1] Add up all devices to get watt-hours per day (Wh/d); the guideline builds its sizing from this daily load, counting DC and AC loads separately. [8]
- In the European Union, phones and (since 28 April 2026) laptops sold must have a USB-C charging port, and producers must give information on the power the device needs and whether it supports fast charging. Check that information, or the label on the device and charger, before relying on a charger. [2]

## Direct DC charging versus an inverter

- Solar panels and batteries produce and store direct current (DC); inverters convert DC to alternating current (AC). [3] An inverter is not needed if you only run devices that use 12 V DC. [9] In the guideline's sizing method, the energy for AC loads is divided by the inverter's DC-to-AC conversion efficiency, so AC loads cost more battery energy than the same DC loads. [8]
- Storage itself loses energy: storage systems use more electricity to charge than they give back. [4]
- So, where a device can be charged from a DC source (for example a USB charger made to run from a 12 V socket), doing so avoids the inverter's loss. This conclusion is editorial, drawn from the sizing method above. Use a charger that can supply the power your device states it needs. [2]
- If you use an inverter for a laptop's mains charger, check that the inverter's output (voltage and waveform) suits the device, and that its input voltage matches the battery. [8][9]

![Charging directly from DC versus through an inverter](images/dc-vs-inverter-charging.svg)

*Figure: direct DC charging needs fewer conversions than charging through an inverter, which loses some energy. Diagram drawn for this pack (OpenCores) from the sources cited in this file; see images/CREDITS.md.*


## Run time: worked calculation (example values)

CALCULATION, not a source figure. Example device ratings are invented to show the method.

1. Example power bank label: 3.7 V, 20,000 mAh. Energy = 3.7 × (20,000 ÷ 1000) = 3.7 × 20 = 74 Wh (formula from [8]).
2. Example laptop drawing 30 W on average while working.
3. Ideal run time = 74 Wh ÷ 30 W ≈ 2.5 hours.
4. Real run time is shorter, because conversion and storage lose energy (storage systems use more electricity to charge than they give back). [4] Through an inverter it is shorter still. The sources read give no single efficiency figure to use; check the inverter's label.

## Solar panel size: worked calculation (example values)

The guideline's method (Sri Lanka, prepared by USAID): [8]

- Battery energy per day = DC loads (Wh/d) + AC loads (Wh/d) ÷ inverter efficiency.
- Total battery energy = (1 + days of autonomy) × battery energy per day.
- Solar energy needed = 1.25 × total battery energy ÷ charge-controller efficiency. The 25 percent is the guideline's rule of thumb for extra solar energy.
- Number of panels = solar energy needed (kWh) ÷ (4 hours × panel rating in kW). The guideline uses 4 hours in this formula.
- It says MPPT controller efficiency can be taken as around 98 percent; for PWM controllers the efficiency is not straightforward and is lower when the panel voltage is much higher than the battery voltage.

CALCULATION with invented example values (all loads DC, no storage days, MPPT controller):
1. Example daily need: 150 Wh (phone, radio and some laptop use, added from their ratings × hours).
2. Total battery energy = (1 + 0) × 150 = 150 Wh.
3. Solar energy needed = 1.25 × 150 ÷ 0.98 ≈ 191 Wh.
4. Panel rating = 191 Wh ÷ 4 hours ≈ 48 W.

## Battery size for cloudy days: worked calculation (example values)

The guideline's formula: battery capacity (Ah) = total battery energy (Wh) ÷ (battery voltage × depth of discharge). Depth of discharge (DoD) is the share of the capacity you use; batteries have a recommended DoD to prevent damage, so take it from the battery maker. The guideline also says capacity varies with temperature and that the battery must be able to supply the largest load and any surge current. [8]

CALCULATION with invented example values: 150 Wh/d, 2 days of autonomy, 12 V battery, example DoD 0.5 (use your battery maker's figure):
1. Total battery energy = (1 + 2) × 150 = 450 Wh.
2. Capacity = 450 ÷ (12 × 0.5) = 450 ÷ 6 = 75 Ah at 12 V.

## Protecting electronics from power surges

1. During an outage, disconnect appliances and electronics: power may return with surges or spikes that cause damage (Ready.gov). [5]

## Saving phone and laptop power

1. Fully charge devices before severe weather, and keep a backup power source such as a charged power bank (Ready.gov, UK government). [6][7]
2. During an outage, use devices as little as possible; switch the phone to low power mode or airplane mode (Ready.gov). [6]
3. Text messages need less bandwidth than calls and may get through when networks are overloaded (Ready.gov). [6]
4. Keep a portable charger in the car (Ready.gov). [6] Never run a vehicle in an attached garage to charge anything (see "Off-grid power: battery safety and car batteries").

## Sources

1. Measuring electricity — US Energy Information Administration (EIA). https://www.eia.gov/energyexplained/electricity/measuring-electricity.php (retrieved 2026-11-15)
2. One common charging solution for all — European Commission, Internal Market, Industry, Entrepreneurship and SMEs. https://single-market-economy.ec.europa.eu/sectors/electrical-and-electronic-engineering-industries-eei/radio-equipment-directive-red/one-common-charging-solution-all_en (retrieved 2026-11-15) © European Union, reused under the Commission's reuse policy (CC BY 4.0).
3. Photovoltaics and electricity — US Energy Information Administration (EIA). https://www.eia.gov/energyexplained/solar/photovoltaics-and-electricity.php (retrieved 2026-11-15)
4. Energy storage for electricity generation — US Energy Information Administration (EIA). https://www.eia.gov/energyexplained/electricity/energy-storage-for-electricity-generation.php (retrieved 2026-11-15)
5. Power Outages — Ready.gov, FEMA (United States). https://www.ready.gov/power-outages (retrieved 2026-11-15)
6. Get Tech Ready — Ready.gov, FEMA (United States). https://www.ready.gov/get-tech-ready (retrieved 2026-11-15)
7. Be ready for emergencies — UK Government (Cabinet Office campaign site). https://beready.campaign.gov.uk/be-ready-for-emergencies/ (retrieved 2026-11-15) Contains public sector information licensed under the Open Government Licence v3.0.
8. Guidelines on Design, Installation, Operation and Maintenance of Stand-Alone Power Systems and Power Backup Systems, Version 1 (sections 4.1, 4.3, 5.3 to 5.5) — prepared by the US Agency for International Development (USAID) Sri Lanka Energy Program; published by the Sri Lanka Sustainable Energy Authority. https://www.energy.gov.lk/images/guidelines-on-design-installation-operation-and-maintenance-of-standalone-power-systems-and-power-backup-systems.pdf (retrieved 2026-11-15). No reuse licence is stated; formulas cited as facts.
9. Field Guide – Setting Up a Basic Solar System (Summer 2023) — USDA Forest Service. https://www.fs.usda.gov/sites/default/files/2023-10/GFT-Setting-Up-a-Solar-System.pdf (retrieved 2026-11-15 from the Internet Archive's copy of this official PDF, snapshot of 8 February 2025, because fs.usda.gov refuses automated requests).

Further reading (not used for the text above; Government of Canada terms allow non-commercial reproduction only): Guidelines for Batteries (section "Calculating the watt-hour (Wh) rating of a battery") (Canadian Air Transport Security Authority (CATSA)), https://www.catsa-acsta.gc.ca/en/what-can-bring/guidelines-batteries ; Photovoltaic Systems: A Buyer's Guide (2002, Cat. No. M92-28/2001E), including Appendix A worksheet (Natural Resources Canada), https://natural-resources.canada.ca/sites/www.nrcan.gc.ca/files/canmetenergy/files/pubs/PhotovoltaicSystemsBuyerGuide.pdf ; Power outages: get prepared (Government of Canada, Canada), https://www.canada.ca/en/services/policing/emergencies/preparedness/get-prepared/hazards-emergencies/power-outages/how-prepare.html
