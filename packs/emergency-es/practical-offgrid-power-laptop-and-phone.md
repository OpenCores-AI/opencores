# Energía sin red: mantener cargados un teléfono y una computadora portátil

Alcance: cómo mantener cargados un teléfono, una computadora portátil o una radio durante un corte de luz largo: carga directa en corriente continua frente a carga a través de un inversor, cómo leer las especificaciones de potencia, cómo calcular la autonomía y el panel solar y la batería necesarios (con cálculos de ejemplo claramente indicados), protección contra sobretensiones y ahorro de energía. Para la seguridad de las baterías, los fusibles y el cableado, leer primero "Energía sin red: conceptos básicos de batería de 12 V y panel solar" y "Energía sin red: seguridad de las baterías y baterías de auto".

Información pública recopilada de las fuentes oficiales citadas abajo. No fue revisada por un médico, electricista, ingeniero ni ningún otro profesional matriculado, y puede contener errores o estar desactualizada. No es asesoramiento médico, eléctrico, legal ni profesional. Verificala con un profesional calificado y con las autoridades de tu zona antes de confiar en ella. En una emergencia, comunicate primero con los servicios de emergencia locales. Usás esta información bajo tu propia responsabilidad.

La electricidad y las baterías pueden matar, quemar o provocar incendios. No trabajes sobre la instalación eléctrica de la casa. Si no estás seguro, pará y consultá a un electricista matriculado.

Las fórmulas vienen de fuentes oficiales: la US Energy Information Administration y una guía de sistemas de energía autónomos preparada por el Programa de Energía de Sri Lanka de USAID para la Sri Lanka Sustainable Energy Authority. Los ejemplos usan especificaciones inventadas para mostrar las cuentas; reemplazalas por los números impresos en tus propios aparatos. Los cálculos son aproximados. En este archivo los miles se escriben sin coma (con espacio o sin separador) para evitar confusiones con la coma decimal.

## Especificaciones de potencia: vatios, vatios-hora y amperios-hora

- La potencia se mide en vatios (W); 1 kilovatio son 1000 W. La energía usada en un tiempo se mide en vatios-hora (Wh): un vatio usado durante una hora. Ejemplo de la EIA: una lámpara de 40 W usada durante cinco horas consume 200 Wh (0.2 kWh). [1]
- La energía de una batería es su capacidad en amperios-hora por su tensión: la guía escribe kWh = Ah × V ÷ 1000, que es lo mismo que Wh = Ah × V. [8] Una capacidad en miliamperios-hora (mAh) está en milésimas de amperio-hora, así que primero hay que dividir por 1000: Wh = V × (mAh ÷ 1000). (El paso de los mAh es una conversión de unidades que agrega el paquete.)
- El consumo diario de un aparato es su potencia nominal por las horas de uso por día (vatios × horas = vatios-hora). [1] Sumar todos los aparatos para obtener los vatios-hora por día (Wh/d); la guía arma su dimensionamiento a partir de este consumo diario, contando por separado las cargas de CC y las de CA. [8]
- En la Unión Europea, los teléfonos y (desde el 28 de abril de 2026) las computadoras portátiles que se venden deben tener puerto de carga USB-C, y los fabricantes deben informar la potencia que necesita el aparato y si admite carga rápida. Verificar esa información, o la etiqueta del aparato y del cargador, antes de confiar en un cargador. [2]

## Carga directa en corriente continua frente a un inversor

- Los paneles solares y las baterías producen y almacenan corriente continua (CC); los inversores convierten la CC en corriente alterna (CA). [3] No hace falta un inversor si solo usás aparatos que funcionan con 12 V de CC. [9] En el método de dimensionamiento de la guía, la energía de las cargas de CA se divide por la eficiencia de conversión de CC a CA del inversor, así que las cargas de CA cuestan más energía de la batería que las mismas cargas en CC. [8]
- El almacenamiento también pierde energía: los sistemas de almacenamiento usan más electricidad para cargarse de la que devuelven. [4]
- Por lo tanto, cuando un aparato se puede cargar desde una fuente de CC (por ejemplo, un cargador USB hecho para funcionar en un enchufe de 12 V), así se evita la pérdida del inversor. Esta conclusión es editorial, a partir del método de dimensionamiento de arriba. Usar un cargador que pueda entregar la potencia que el aparato indica que necesita. [2]
- Si usás un inversor para el cargador de red de una computadora portátil, comprobar que la salida del inversor (tensión y forma de onda) sirva para el aparato, y que su tensión de entrada corresponda a la batería. [8][9]

![Carga directa en corriente continua frente a carga a través de un inversor](images/dc-vs-inverter-charging.svg)

*Figura: la carga directa en CC necesita menos conversiones que la carga a través de un inversor, que pierde algo de energía. Diagrama dibujado para este paquete (OpenCores) a partir de las fuentes citadas en este archivo; ver images/CREDITS.md.*

## Autonomía: cálculo de ejemplo (valores de ejemplo)

CÁLCULO, no es un dato de una fuente. Las especificaciones de ejemplo son inventadas para mostrar el método.

1. Etiqueta de ejemplo de un cargador portátil: 3.7 V, 20 000 mAh. Energía = 3.7 × (20 000 ÷ 1000) = 3.7 × 20 = 74 Wh (fórmula de [8]).
2. Computadora portátil de ejemplo que consume 30 W en promedio mientras se trabaja.
3. Autonomía ideal = 74 Wh ÷ 30 W ≈ 2.5 horas.
4. La autonomía real es menor, porque la conversión y el almacenamiento pierden energía (los sistemas de almacenamiento usan más electricidad para cargarse de la que devuelven). [4] A través de un inversor es todavía menor. Las fuentes consultadas no dan una única cifra de eficiencia para usar; revisá la etiqueta del inversor.

## Tamaño del panel solar: cálculo de ejemplo (valores de ejemplo)

El método de la guía (Sri Lanka, preparada por USAID): [8]

- Energía diaria de la batería = cargas de CC (Wh/d) + cargas de CA (Wh/d) ÷ eficiencia del inversor.
- Energía total de la batería = (1 + días de autonomía) × energía diaria de la batería.
- Energía solar necesaria = 1.25 × energía total de la batería ÷ eficiencia del regulador de carga. El 25 por ciento es la regla práctica de la guía para la energía solar adicional.
- Cantidad de paneles = energía solar necesaria (kWh) ÷ (4 horas × potencia del panel en kW). La guía usa 4 horas en esta fórmula.
- Dice que la eficiencia de un regulador MPPT se puede tomar como de alrededor del 98 por ciento; para los reguladores PWM la eficiencia no es sencilla de calcular y es menor cuando la tensión del panel es mucho más alta que la de la batería.

CÁLCULO con valores de ejemplo inventados (todas las cargas en CC, sin días de almacenamiento, regulador MPPT):
1. Necesidad diaria de ejemplo: 150 Wh (teléfono, radio y algo de uso de la computadora portátil, sumados a partir de su potencia × horas).
2. Energía total de la batería = (1 + 0) × 150 = 150 Wh.
3. Energía solar necesaria = 1.25 × 150 ÷ 0.98 ≈ 191 Wh.
4. Potencia del panel = 191 Wh ÷ 4 horas ≈ 48 W.

## Tamaño de la batería para días nublados: cálculo de ejemplo (valores de ejemplo)

La fórmula de la guía: capacidad de la batería (Ah) = energía total de la batería (Wh) ÷ (tensión de la batería × profundidad de descarga). La profundidad de descarga (DoD) es la parte de la capacidad que se usa; las baterías tienen una DoD recomendada para evitar daños, así que tomala del fabricante de la batería. La guía también dice que la capacidad cambia con la temperatura y que la batería tiene que poder abastecer la carga más grande y cualquier corriente de arranque. [8]

CÁLCULO con valores de ejemplo inventados: 150 Wh/d, 2 días de autonomía, batería de 12 V, DoD de ejemplo 0.5 (usá la cifra del fabricante de tu batería):
1. Energía total de la batería = (1 + 2) × 150 = 450 Wh.
2. Capacidad = 450 ÷ (12 × 0.5) = 450 ÷ 6 = 75 Ah a 12 V.

## Proteger los aparatos electrónicos de las sobretensiones

1. Durante un corte, desconectar los electrodomésticos y los aparatos electrónicos: la energía puede volver con sobretensiones o picos que causan daños (Ready.gov). [5]

## Ahorrar batería del teléfono y de la computadora

1. Cargar por completo los aparatos antes de que llegue el mal tiempo, y tener una fuente de energía de respaldo, como un cargador portátil cargado (Ready.gov, gobierno del Reino Unido). [6][7]
2. Durante un corte, usar los aparatos lo menos posible; poner el teléfono en modo de ahorro de energía o en modo avión (Ready.gov). [6]
3. Los mensajes de texto necesitan menos ancho de banda que las llamadas y pueden llegar cuando las redes están saturadas (Ready.gov). [6]
4. Tener un cargador portátil en el auto (Ready.gov). [6] Nunca hacer funcionar un vehículo en un garaje unido a la casa para cargar algo (ver "Energía sin red: seguridad de las baterías y baterías de auto").

## Fuentes

1. Measuring electricity — US Energy Information Administration (EIA). https://www.eia.gov/energyexplained/electricity/measuring-electricity.php (consultado el 2026-11-15)
2. One common charging solution for all — Comisión Europea, Internal Market, Industry, Entrepreneurship and SMEs. https://single-market-economy.ec.europa.eu/sectors/electrical-and-electronic-engineering-industries-eei/radio-equipment-directive-red/one-common-charging-solution-all_en (consultado el 2026-11-15) © European Union, reused under the Commission's reuse policy (CC BY 4.0).
3. Photovoltaics and electricity — US Energy Information Administration (EIA). https://www.eia.gov/energyexplained/solar/photovoltaics-and-electricity.php (consultado el 2026-11-15)
4. Energy storage for electricity generation — US Energy Information Administration (EIA). https://www.eia.gov/energyexplained/electricity/energy-storage-for-electricity-generation.php (consultado el 2026-11-15)
5. Power Outages — Ready.gov, FEMA (Estados Unidos). https://www.ready.gov/power-outages (consultado el 2026-11-15)
6. Get Tech Ready — Ready.gov, FEMA (Estados Unidos). https://www.ready.gov/get-tech-ready (consultado el 2026-11-15)
7. Be ready for emergencies — UK Government (sitio de campaña de la Cabinet Office). https://beready.campaign.gov.uk/be-ready-for-emergencies/ (consultado el 2026-11-15) Contains public sector information licensed under the Open Government Licence v3.0.
8. Guidelines on Design, Installation, Operation and Maintenance of Stand-Alone Power Systems and Power Backup Systems, Version 1 (secciones 4.1, 4.3, 5.3 a 5.5) — preparada por el Programa de Energía de Sri Lanka de la US Agency for International Development (USAID); publicada por la Sri Lanka Sustainable Energy Authority. https://www.energy.gov.lk/images/guidelines-on-design-installation-operation-and-maintenance-of-standalone-power-systems-and-power-backup-systems.pdf (consultado el 2026-11-15). No reuse licence is stated; formulas cited as facts.
9. Field Guide – Setting Up a Basic Solar System (verano de 2023) — USDA Forest Service. https://www.fs.usda.gov/sites/default/files/2023-10/GFT-Setting-Up-a-Solar-System.pdf (consultado el 2026-11-15 en la copia de este PDF oficial del Internet Archive, captura del 8 de febrero de 2025, porque fs.usda.gov rechaza las solicitudes automatizadas).

Lecturas adicionales (no se usaron para el texto de arriba; las condiciones del Gobierno de Canadá solo permiten la reproducción no comercial): Guidelines for Batteries (sección "Calculating the watt-hour (Wh) rating of a battery") (Canadian Air Transport Security Authority (CATSA)), https://www.catsa-acsta.gc.ca/en/what-can-bring/guidelines-batteries ; Photovoltaic Systems: A Buyer's Guide (2002, Cat. No. M92-28/2001E), incluida la planilla del Apéndice A (Natural Resources Canada), https://natural-resources.canada.ca/sites/www.nrcan.gc.ca/files/canmetenergy/files/pubs/PhotovoltaicSystemsBuyerGuide.pdf ; Power outages: get prepared (Gobierno de Canadá), https://www.canada.ca/en/services/policing/emergencies/preparedness/get-prepared/hazards-emergencies/power-outages/how-prepare.html
