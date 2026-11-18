# Paquete de emergencias y supervivencia (edición en español)

**Leé primero `DISCLAIMER.md`.** Información pública recopilada de fuentes oficiales citadas; no fue revisada por un médico, electricista, ingeniero ni ningún otro profesional matriculado y no es asesoramiento médico, eléctrico, legal ni profesional. Verificala con las autoridades de tu zona y usala bajo tu propia responsabilidad.

Referencia sin conexión para emergencias, en español rioplatense (Argentina), comprensible en el resto de América Latina: preparación, agua segura, saneamiento, primeros auxilios, amenazas naturales y provocadas por el ser humano, señales y orientación, energía sin red, radio de emergencia, números de emergencia de todo el mundo y contenido de Argentina y América Latina. Versión 0.3.0, 104 archivos de temas y 1 habilidad (skill), unas 136 000 palabras. Es la edición completa en español de `packs/emergency/` (inglés, versión 0.3.0): los mismos archivos, con los mismos nombres.

## Qué es

- Resúmenes breves y prácticos escritos para OpenCores a partir de páginas oficiales públicas: organismos federales de EE. UU. (Ready.gov / FEMA, CDC, NIH / MedlinePlus, EPA, FDA, NOAA / Servicio Meteorológico Nacional, USGS, Servicio de Parques Nacionales, Guardia Costera, OSHA, CPSC, EIA, manuales del Ejército aprobados para difusión pública, el Código de Regulaciones Federales), páginas del gobierno del Reino Unido y del NHS (Open Government Licence), la oficina de gestión de emergencias de la región de Wellington, Nueva Zelanda (CC BY 4.0), la Comisión Europea, una guía de energía sin red de USAID y la Sri Lanka Sustainable Energy Authority, y sitios gubernamentales latinoamericanos (argentina.gob.ar con licencia CC BY 4.0; sitios de Chile, Brasil, México y otros solo para datos).
- Cada archivo es la traducción fiel del archivo del mismo nombre en inglés, o fue escrito directamente desde fuentes en español (archivos `regional-*`). Las cifras y los marcadores de cita son idénticos en ambas ediciones; la comparación está en `VERIFICATION.md`.
- Registro rioplatense (Argentina): los pasos van en infinitivo, se usa voseo cuando el texto se dirige al lector, y el vocabulario es argentino, con la palabra de otros países entre paréntesis la primera vez (por ejemplo, "heladera (refrigerador)", "barbijo (mascarilla, tapabocas)").
- Cada archivo termina con `## Fuentes` (título, organismo, URL, fecha de consulta y nota de licencia) y usa marcadores como `[1]` para vincular cada indicación con su fuente.
- Cuando las fuentes oficiales dan cifras distintas, el archivo muestra cada cifra, dice quién la da y cuál es la más prudente.
- Cada archivo de contenido empieza, debajo de su línea de alcance, con el descargo de responsabilidad del paquete (ver `DISCLAIMER.md`); los archivos de energía sin red y el de generadores agregan una advertencia eléctrica. Los archivos médicos agregan después: "Esta es información general de primeros auxilios tomada de las fuentes públicas citadas. No reemplaza a los servicios de emergencia ni a un profesional de la salud. Si podés comunicarte con los servicios de emergencia, llamá primero."

## Qué no es

- No contiene dosis de medicamentos, con una excepción: el archivo sobre ACV y ataque al corazón cita la indicación del NHS (Reino Unido) de tomar aspirina mientras se espera la ayuda, con su cifra, tal como el NHS y el Resuscitation Council UK la dan al público. La ronda 3 quitó la tabla de dosis de yoduro de potasio y otras dosis; seguir las instrucciones oficiales y el prospecto o la etiqueta del producto.
- No es consejo médico ni un curso de primeros auxilios, ni reemplaza a los servicios de emergencia. Si podés comunicarte con los servicios de emergencia, llamá primero.
- No es oficial: los organismos citados no revisaron ni avalaron este texto.
- No está completo. Lo que no se pudo respaldar con una página descargable se dejó afuera, y cada archivo dice qué falta. Faltan, entre otras cosas: las frecuencias de las radios nacionales del Reino Unido, Perú, Uruguay, Chile y la mayor parte de América Latina; recomendaciones de preparación del hogar de Ecuador, Bolivia, Paraguay y América Central; una tabla de fusibles y sección de cable para instalaciones en tierra. Ver `VERIFICATION.md`.

## Contenido según el país

- Los números de emergencia cambian según el país. `practical-emergency-numbers*.md` y `emergency-numbers.json` dan los números de 235 países y territorios según los consejos de viaje del gobierno del Reino Unido (las cifras canadienses aparecen solo como datos citados para comparar); Argentina tiene además su propio archivo detallado (`regional-argentina-emergency-numbers.md`). Confirmá los números locales y anotalos ahora.
- Muchos archivos de primeros auxilios y amenazas vienen de fuentes de EE. UU. (911, nombres de alertas, grados Fahrenheit y unidades estadounidenses). Las unidades métricas van primero; "unos" o "alrededor de" indica una conversión agregada por los autores. Las cantidades de medicamentos y desinfectantes nunca se convierten.
- Los archivos `regional-*` indican de qué país es cada recomendación. Las recomendaciones, los organismos y los productos (por ejemplo, la concentración de la lavandina (lejía, cloro doméstico)) cambian según el país.
- Las reglas de radio (canales, potencia, licencias) de los archivos de radio son las de EE. UU. salvo que se indique otra cosa; consultá al ente regulador de tu país.

## Archivos

- `prep-*`: kit, plan de comunicación familiar, reserva de agua y de alimentos.
- `water-*`: hacer segura el agua para beber; cantidades de lavandina por organismo.
- `first-aid-*`: hemorragias, RCP (adultos, niños, bebés), atragantamiento (adultos, niños, bebés), quemaduras, fracturas, shock, heridas, convulsiones, ACV e infarto, enfermedades por calor, hipotermia, intoxicaciones, anafilaxia, deshidratación y rehidratación oral (incluido un suero casero), monóxido de carbono.
- `hazard-*`: sismo, inundación, huracán, tornado, incendio forestal y humo, calor extremo, tormenta invernal, corte de luz, tormenta eléctrica, tsunami, ceniza volcánica, deslizamiento, emergencia química, emergencia nuclear o radiológica (yoduro de potasio: para qué sirve; sin dosis), pandemia.
- `practical-*`: saneamiento e inodoros sin agua, alimentos después de un corte y temperaturas de cocción, señales y símbolos tierra-aire, orientación sin brújula, qué hacer si te perdés, llamar y mandar mensajes a emergencias, números de emergencia por región, energía sin red (batería de 12 V, seguridad de baterías, mantener cargados teléfono y computadora), radio de emergencia (recibir alertas; radios bidireccionales), refugio y abrigo, generadores y estufas, niños, personas mayores, personas con discapacidad, mascotas, salud mental.
- `regional-*`: Argentina (números de emergencia, organismos y alertas del SMN, fenómenos meteorológicos, estufas y monóxido de carbono, preparación del hogar); Argentina, Chile y México (sismos, volcanes, tsunami, aluviones, incendios forestales, alertas por ciclones); sudestada en el Río de la Plata, huaicos en Perú, niveles de alerta volcánica de Argentina y Chile, recomendaciones de Uruguay ante inundaciones, temporada de ciclones en Colombia; salud en América Latina (dengue, Zika y chikungunya, hantavirus, leptospirosis, Chagas, cólera, agua segura después de inundaciones, mordeduras de serpiente y picaduras de alacrán y de araña).
- `skills/offgrid-power-helper.md`: habilidad que dimensiona un sistema pequeño de batería y panel solar paso a paso con las fórmulas del paquete y repite siempre sus límites de seguridad.
- `images/`: 10 diagramas SVG dibujados para este paquete, con textos en español (sistema de 12 V con orden de conexión, carga directa en CC frente a inversor, inodoro de dos baldes y distancias de las letrinas, niveles de alerta volcánica, tippy tap, métodos del palo y la sombra y del reloj, símbolos tierra-aire, pasos para desinfectar el agua, planilla del plan familiar, colores de alerta del SMN de Argentina). Créditos en `images/CREDITS.md`.
- `emergency-numbers.json`: código de país ISO a números de policía, ambulancia, bomberos y número general, con la fuente. `emergency-radio.json`: código ISO a sistema de alertas, frecuencias de las emisoras nacionales cuando la emisora las publica (AR, BR, CO, ES, MX), radio meteorológica, radios sin licencia y ente regulador, solo con datos de fuentes oficiales. Los dos son copias sin cambios de los archivos de la edición en inglés (nombres de países y notas en inglés) y no figuran en "files" de `pack.json`.
- `pack.json`: metadatos, lista de archivos y de todas las URL de las fuentes. `DISCLAIMER.md`: el descargo de responsabilidad completo. `VERIFICATION.md`: comparación de cifras con la edición en inglés y lista para la revisión humana (excluido del contenido del paquete).

## Cómo se hizo

Las páginas se descargaron como texto sin procesar el 2026-11-14 y el 2026-11-15, se volvieron a descargar para una segunda verificación, y las cifras y los marcadores de cita se compararon con la edición en inglés sección por sección. El texto fue escrito y revisado por agentes de IA y todavía no lo revisó un profesional de la salud, un electricista ni un especialista en emergencias. Ver `VERIFICATION.md` y `packs/emergency/VERIFICATION.md`.

## Cómo informar un error

Si algo de este paquete está mal, no se entiende o está desactualizado, informalo a quienes mantienen OpenCores por el sistema de seguimiento de problemas o el canal de comentarios del proyecto. Incluí el nombre del archivo, el título de la sección, la frase y, si podés, la página oficial que muestra la información correcta. Las correcciones de cifras críticas para la seguridad se tratan como urgentes.

## Licencia

Texto escrito para OpenCores a partir de fuentes oficiales públicas. Fuentes federales de EE. UU.: dominio público. Fuentes del Reino Unido: Contains public sector information licensed under the Open Government Licence v3.0. Fuentes de la UE: © European Union, reused under the Commission's reuse policy (CC BY 4.0). Fuentes de argentina.gob.ar: Creative Commons Atribución 4.0 Internacional. WREMO (Nueva Zelanda): CC BY 4.0. Las páginas del Gobierno de Canadá solo permiten la reproducción no comercial, así que se usan solo para datos breves citados o como lecturas adicionales. gov.br declara CC BY-ND 3.0 (solo datos). Los demás sitios sin licencia de reutilización declarada se citan solo para datos. Ver las Fuentes de cada archivo y la nota de licencia de `pack.json`.
