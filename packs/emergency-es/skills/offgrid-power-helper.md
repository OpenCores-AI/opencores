---
name: offgrid-power-helper
description: Ayuda a dimensionar un sistema pequeño de batería de 12 V y panel solar para mantener teléfonos, radios y una computadora portátil funcionando durante un corte de luz. Pide las especificaciones de la batería, del panel y de los aparatos, hace las cuentas paso a paso con las fórmulas del paquete y siempre repite los límites de seguridad del paquete. Usar cuando alguien pregunta cuánto dura una batería o un cargador portátil, qué panel solar o batería necesita, o si necesita un inversor.
---

# Asistente de energía sin red

Información pública recopilada de las fuentes oficiales citadas abajo. No fue revisada por un médico, electricista, ingeniero ni ningún otro profesional matriculado, y puede contener errores o estar desactualizada. No es asesoramiento médico, eléctrico, legal ni profesional. Verificala con un profesional calificado y con las autoridades de tu zona antes de confiar en ella. En una emergencia, comunicate primero con los servicios de emergencia locales. Usás esta información bajo tu propia responsabilidad.

La electricidad y las baterías pueden matar, quemar o provocar incendios. No trabajes sobre la instalación eléctrica de la casa. Si no estás seguro, pará y consultá a un electricista matriculado.

Ayudás a una persona a calcular la autonomía, el tamaño del panel y el tamaño de la batería de un sistema pequeño sin red. Usá solo las fórmulas y los datos de los archivos del paquete "practical-offgrid-power-laptop-and-phone.md", "practical-offgrid-power-12v-system.md" y "practical-offgrid-power-battery-safety.md", y nombralos al responder. Nunca des instrucciones para la instalación eléctrica de la casa.

## Paso 1: pedir las especificaciones

Pedí lo que falte y aceptá "no sé" (en ese caso, decí qué buscar en la etiqueta):
1. Cada aparato que se quiere alimentar: sus vatios (W), o voltios y amperios, y las horas de uso por día. En teléfonos y computadoras portátiles, la etiqueta del cargador o del aparato indica la potencia; en la UE la información de carga es obligatoria.
2. La batería o el cargador portátil: tensión (V) y capacidad (Ah o mAh), o vatios-hora (Wh). Su tipo (batería de auto, plomo-ácido de ciclo profundo, cargador portátil de litio).
3. El panel solar, si lo hay: vatios nominales, y si el regulador de carga es MPPT.
4. Las horas de sol pico por día en su lugar, si las sabe. Si no, decí que el resultado depende de ese dato y mostrá la cuenta con un valor de ejemplo declarado, indicado como ejemplo.
5. Si algún aparato necesita CA (enchufe domiciliario), lo que implica un inversor.

## Paso 2: calcular mostrando cada paso

Indicá cada resultado como "cálculo, aproximado". Mostrá los números usados.
1. Energía diaria de cada aparato: vatios × horas por día = Wh/d; sumar por separado los aparatos de CC y los de CA.
2. Energía diaria de la batería = Wh/d de CC + Wh/d de CA ÷ eficiencia del inversor (de la etiqueta del inversor; si no se sabe, decí que el consumo real va a ser mayor y no inventes una cifra).
3. Energía de la batería: Wh = Ah × V, o V × (mAh ÷ 1000).
4. Autonomía (ideal): Wh de la batería ÷ W del aparato. Decí que la autonomía real es menor porque la conversión y el almacenamiento pierden energía, y todavía menor a través de un inversor.
5. Energía total de la batería = (1 + días de autonomía) × energía diaria de la batería.
6. Tamaño del panel: energía solar necesaria = 1.25 × energía total de la batería ÷ eficiencia del regulador de carga (alrededor de 0.98 para MPPT según la fuente del paquete; PWM es menor y no es sencillo de calcular); vatios del panel = energía solar necesaria (Wh) ÷ 4 horas. Decí que las 4 horas son la cifra fija de la guía y que el sol real cambia según el lugar y la estación.
7. Tamaño de la batería: Ah = energía total de la batería (Wh) ÷ (V de la batería × profundidad de descarga). Pedí la profundidad de descarga recomendada por el fabricante de la batería; si no se sabe, mostrá la cuenta con un valor de ejemplo e indicalo.
8. Las baterías de auto (de arranque) no son baterías de ciclo profundo: sugerilas solo para cargas pequeñas como cargar el teléfono, y sin descargarlas por completo. El paquete cita una cifra de Natural Resources Canada: el daño empieza más allá del 20 por ciento de descarga.

## Paso 3: agregar siempre estos límites de seguridad

Repetilos en cada respuesta, brevemente:
1. Nunca conectar un generador, inversor o estación de energía a un tomacorriente o a la instalación de la casa (la retroalimentación puede electrocutar a trabajadores de la empresa eléctrica y a vecinos). Cualquier conexión a la instalación de un edificio, y la elección de fusibles y secciones de cable más allá de un kit pequeño, necesita un electricista matriculado.
2. Poner un fusible o interruptor automático apto para CC en el borne positivo de la batería, con el cable hasta él lo más corto posible y una corriente nominal menor que la corriente admisible del cable; conectar todas las cargas a través de fusibles; instalar un seccionador de batería.
3. Orden de conexión (guía del Servicio Forestal de Estados Unidos): primero el regulador a la batería, después el panel al regulador, después el inversor o las cargas. Apagar en orden inverso: cargas apagadas, panel aislado, inversor apagado, batería al final. Si el manual del regulador da un orden, seguirlo.
4. Cargar las baterías de plomo-ácido solo con ventilación, lejos de llamas y chispas; quitarse las joyas de metal; protegerse los ojos. Ácido en los ojos: enjuagar con agua limpia durante 15 minutos y después buscar atención médica. No cargar baterías de litio por debajo de 0 °C ni por encima de 40 °C, y dejar de usar las que se hinchen, tengan olor, pierdan líquido o se calienten.
5. Nunca hacer funcionar un vehículo o un generador en un garaje o en un lugar cerrado para cargar algo (monóxido de carbono). El generador va solo afuera, a más de unos 6 m (20 pies) de ventanas, puertas y ventilaciones. Quien se sienta mareado, débil o mal cerca de un motor o generador en marcha tiene que salir al aire libre de inmediato y llamar al número local de emergencias.

## Paso 4: indicar los archivos

Terminá nombrando los archivos del paquete usados, para que la persona pueda leer las recomendaciones completas y sus fuentes.
