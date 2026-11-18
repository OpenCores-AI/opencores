# Energía sin red: conceptos básicos de batería de 12 V y panel solar

Alcance: las partes de un sistema pequeño de batería de 12 voltios y panel solar (batería, regulador de carga, panel, inversor), el orden en que se conectan y desconectan, los fusibles y seccionadores, la sección de cable, por qué nunca se debe inyectar energía en la instalación eléctrica de la casa, y cuándo hace falta un electricista matriculado. No da instrucciones para la instalación eléctrica domiciliaria (120 V o 230 V).

Información pública recopilada de las fuentes oficiales citadas abajo. No fue revisada por un médico, electricista, ingeniero ni ningún otro profesional matriculado, y puede contener errores o estar desactualizada. No es asesoramiento médico, eléctrico, legal ni profesional. Verificala con un profesional calificado y con las autoridades de tu zona antes de confiar en ella. En una emergencia, comunicate primero con los servicios de emergencia locales. Usás esta información bajo tu propia responsabilidad.

La electricidad y las baterías pueden matar, quemar o provocar incendios. No trabajes sobre la instalación eléctrica de la casa. Si no estás seguro, pará y consultá a un electricista matriculado.

Fuentes: una guía de campo del Servicio Forestal de Estados Unidos para armar un sistema solar básico (2023), una guía de sistemas de energía autónomos preparada por el Programa de Energía de Sri Lanka de la Agencia de Estados Unidos para el Desarrollo Internacional (USAID) y publicada por la Sri Lanka Sustainable Energy Authority, la Energy Information Administration de Estados Unidos y la Consumer Product Safety Commission de Estados Unidos. Los reglamentos eléctricos cambian según el país: donde tu país tiene sus propias reglas de instalación, se aplican esas.

La seguridad de las baterías, los tipos de batería y el uso de la batería del auto están en "Energía sin red: seguridad de las baterías y baterías de auto".

## Sistema de 12 V: las cuatro partes principales

- Panel solar (módulo fotovoltaico): convierte la luz del sol en corriente continua (CC). La mayoría de los paneles fijos miran directamente al sur en el hemisferio norte, o directamente al norte en el hemisferio sur. [2] Cualquier sombra sobre un panel puede reducir drásticamente o cortar su producción. [1]
- Batería: almacena energía en CC. Para las baterías de plomo-ácido, la guía dice que las "baterías solares de ciclo profundo" (traducción) son el tipo más adecuado para almacenar energía; las baterías de arranque (de auto) son de otro tipo. [3] Si usás una batería de litio-ferrofosfato (LiFePO4), usar un regulador hecho para cargarla. [1]
- Regulador de carga (controlador de carga): carga la batería desde el panel sin sobrecargarla; la mayoría de los reguladores modernos también protegen la batería de la descarga excesiva. Convierte CC en CC. [3] Tiene que corresponder a la tensión y a la química de la batería y tener una corriente nominal lo bastante alta para los paneles conectados a él. [1]
- Inversor: convierte CC en corriente alterna (CA). Los inversores se conectan a la batería y están hechos para una sola tensión de batería (por ejemplo, 12 V); comprobar que la tensión de entrada del inversor corresponda a tu batería y que su salida sirva para los aparatos que vas a usar. [1][3] No hace falta para los aparatos que funcionan con 12 V de CC. [1]

![Sistema solar pequeño de 12 V: panel, regulador de carga, batería, cargas de CC e inversor, con el orden de conexión numerado del 1 al 3 y los fusibles cerca de la batería](images/offgrid-12v-system.svg)

*Figura: partes de un sistema solar pequeño de 12 V, el orden de conexión de la guía del Servicio Forestal de Estados Unidos (1 batería al regulador, 2 panel al regulador, 3 inversor o cargas) y dónde va el fusible principal. Diagrama dibujado para este paquete (OpenCores) a partir de las fuentes citadas en este archivo; ver images/CREDITS.md.*

## Sistema de 12 V: orden de conexión de las partes

La guía de campo del Servicio Forestal de Estados Unidos para un sistema básico (una batería de 12 V, un regulador genérico, un panel de 100 W y un inversor pequeño) da este orden: [1]

1. Revisar la batería: limpiar la corrosión de los bornes y medir su tensión. La guía pide una batería razonablemente cargada: más de 12.2 V para plomo-ácido, al menos 13.4 V para LiFePO4.
2. Conectar PRIMERO el regulador de carga a la batería: el cable "−" del regulador al borne "−" de la batería, el cable "+" del regulador al borne "+" de la batería. La guía dice: "NO conectar los paneles solares hasta DESPUÉS de haber conectado las baterías" (traducción).
3. Después conectar el panel solar al regulador. Si hay más de un panel, conectarlos de a uno.
4. Después conectar el inversor a la batería (en el mismo punto que el regulador) y enchufar los aparatos en el inversor.
5. Volver a medir la tensión de la batería: con buen sol y un regulador que funcione, debería subir despacio, y el regulador debería dejar de cargar en el punto correcto.

Respetar la polaridad en cada paso: conectar solo + con + y − con −. [1] La guía usa cables con pinzas (cocodrilo) para corrientes pequeñas y dice que los terminales de ojal dan mejores conexiones para una carga fuerte o un inversor con mucho consumo. [1]

La guía de Sri Lanka agrega, para cualquier instalación: seguir las instrucciones de los fabricantes, usar herramientas aisladas para evitar cortocircuitos, rotular todos los interruptores y cables, y comprobar la polaridad de todas las conexiones antes de usar el sistema. [3]

## Sistema de 12 V: orden de desconexión (apagado)

El procedimiento de apagado de la guía de Sri Lanka, escrito para un sistema autónomo que además tiene un tablero de CA, es: [3]

1. Donde sea posible, apagar primero todos los aparatos, las luces y las heladeras (refrigeradores).
2. Cortar el lado de la alimentación de CA (el interruptor principal de CA).
3. Aislar los paneles solares (abrir los seccionadores de CC del lado de los paneles).
4. Apagar el inversor.
5. Abrir al final el seccionador de la batería (los interruptores automáticos de la batería).

Para volver a encender, dice seguir el procedimiento en orden inverso. [3] Esto coincide con el orden del Servicio Forestal de Estados Unidos: la batería se conecta primero y se desconecta al final; los paneles nunca quedan conectados a un regulador que no tiene batería. [1][3]

El manual de tu regulador de carga puede dar su propio orden. Si lo da, seguirlo.

## Sistema de 12 V: fusibles, interruptores automáticos y seccionadores

Indicaciones para instalaciones en tierra (guía de Sri Lanka): [3]

1. Los sistemas de CC producen corrientes altas que pueden calentar los cables y las baterías y provocar un incendio. Conectar todas las cargas a través de fusibles de CC.
2. Poner un dispositivo de protección contra sobrecorriente (fusible o interruptor automático) en el borne positivo de salida de la batería, con el cable entre el borne de la batería y el dispositivo "lo más corto posible" (traducción).
3. Ese dispositivo tiene que ser apto para CC, tener una tensión nominal de al menos 1.25 veces la tensión nominal de la batería, y una capacidad de corte mayor que la corriente de cortocircuito de la batería.
4. La corriente nominal de un fusible o de un interruptor automático tiene que ser menor que la corriente admisible del cable que protege. En los sistemas de CC se suelen usar fusibles de acción lenta.
5. Instalar un seccionador (interruptor) de batería que desconecte tanto el cable positivo como el negativo, también apto para CC y para al menos 1.25 veces la tensión de la batería.
6. Poner un fusible o un interruptor automático entre el panel solar y el regulador (es un punto de la lista de control de instalación de la guía).
7. Mantener los fusibles, los interruptores automáticos y los seccionadores, que pueden hacer chispas, fuera del gabinete de la batería, en un lugar ventilado y lejos de los gases de la batería.

## Sistema de 12 V: sección del cable

- Las fuentes para instalaciones en tierra leídas para este paquete no dan una tabla de sección de cable para sistemas pequeños de 12 V. La guía de Sri Lanka dice solo que el fusible tiene que tener una corriente nominal menor que la corriente admisible del cable y que la instalación tiene que seguir las reglas de cableado. [3] Usar las reglas de instalación de tu país o consultar a un electricista matriculado.
- Ubicar las baterías cerca de los paneles solares, pero no donde les hagan sombra. [1] Los cables de CC largos y finos pierden tensión: la guía del Servicio Forestal de Estados Unidos muestra la tensión de salida de un inversor grande que baja "por la caída de tensión de la corriente alta en los cables de CC que van al inversor" (traducción). [1]
- No se encontró ninguna tabla de fusibles ni de sección de cable de una fuente oficial para instalaciones en tierra, así que no se da ninguna. Una tabla de cableado de embarcaciones usada en versiones anteriores de este paquete se quitó en la ronda 3.

## Nunca inyectar energía en la instalación eléctrica de la casa

- Nunca alimentar la instalación de la casa enchufando un generador en un tomacorriente ("retroalimentación", backfeeding). La Comisión de Seguridad de Productos de Consumo de Estados Unidos dice que es extremadamente peligroso, pone en riesgo de electrocución a los trabajadores de la empresa eléctrica y a los vecinos conectados al mismo transformador, y anula las protecciones de los circuitos de la casa. [4]
- Este paquete aplica la misma regla a los inversores y a las estaciones de energía con batería: conectar los aparatos directamente a ellos, nunca a un tomacorriente de la pared. Esa frase es editorial; el organismo citado habla de generadores.

## Cuándo hace falta un electricista matriculado

- Para cualquier conexión a la instalación eléctrica fija de un edificio. [3][4]
- La guía de Sri Lanka dice que la instalación de un sistema de baterías "debe ser realizada por profesionales calificados" (traducción), que la instalación tiene que seguir las reglas de cableado y las normas de seguridad, y que los circuitos se deben inspeccionar y probar (nombra la norma británica de instalaciones eléctricas BS 7671). [3]
- Para elegir la sección de los cables y la corriente de los fusibles en cualquier cosa que vaya más allá de un kit pequeño enchufable. [3]

## Fuentes

1. Field Guide – Setting Up a Basic Solar System (verano de 2023), National Greening Fire Team — USDA Forest Service (Estados Unidos). https://www.fs.usda.gov/sites/default/files/2023-10/GFT-Setting-Up-a-Solar-System.pdf (consultado el 2026-11-15; fs.usda.gov rechaza las solicitudes automatizadas, así que el texto se leyó de la copia de este PDF oficial del Internet Archive, captura del 8 de febrero de 2025: https://web.archive.org/web/20250208230645/https://www.fs.usda.gov/sites/default/files/2023-10/GFT-Setting-Up-a-Solar-System.pdf). The guide credits its author, a Washington State Department of Natural Resources employee; cited for facts with attribution.
2. Photovoltaics and electricity — US Energy Information Administration (EIA). https://www.eia.gov/energyexplained/solar/photovoltaics-and-electricity.php (consultado el 2026-11-15)
3. Guidelines on Design, Installation, Operation and Maintenance of Stand-Alone Power Systems and Power Backup Systems, Version 1 — preparada por el Programa de Energía de Sri Lanka de la US Agency for International Development (USAID); publicada por la Sri Lanka Sustainable Energy Authority. https://www.energy.gov.lk/images/guidelines-on-design-installation-operation-and-maintenance-of-standalone-power-systems-and-power-backup-systems.pdf (consultado el 2026-11-15). No reuse licence is stated; cited for facts only.
4. Portable Generator Hazards, CPSC Safety Alert (octubre de 2021) — US Consumer Product Safety Commission. https://www.cpsc.gov/s3fs-public/5123_SafetyAlert_PortableGenerators_102021.pdf (consultado el 2026-11-15)

Lecturas adicionales (no se usaron para el texto de arriba): Photovoltaic Systems: A Buyer's Guide (Natural Resources Canada, 2002), https://natural-resources.canada.ca/sites/www.nrcan.gc.ca/files/canmetenergy/files/pubs/PhotovoltaicSystemsBuyerGuide.pdf ; Power outages: get prepared (Gobierno de Canadá), https://www.canada.ca/en/services/policing/emergencies/preparedness/get-prepared/hazards-emergencies/power-outages/how-prepare.html
