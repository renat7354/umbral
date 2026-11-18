/**
 * La prosa literal de los turnos de prueba, copiada tal cual de las partidas
 * guardadas (niveles*.txt, vinculos1.txt, ecos1.txt, ecos2.txt). No se toca:
 * el banco mide al extractor sobre lo que de verdad escribió el Narrador.
 *
 * Clave: '<partida>#<turno>' (turno contado desde 1).
 */

export const PROSAS: Record<string, { accion: string; prosa: string }> = {
  'niveles#3': {
    accion: `Me planto delante del sumo sacerdote y le exijo, delante de todos, que nos enseñe las tablillas y diga cuántos invocados murieron antes que nosotros.`,
    prosa: `Las palabras suben hasta la galería y allí se quedan, flotando sobre el incienso, mientras el roce de las túnicas se apaga de golpe. Abajo, Valentina ha pasado sus propias manos a la cabeza de Haruto sin decir nada y no levanta la vista; solo mueve la barbilla un grado hacia ti, hacia la escalera.

El hombre de la estola dorada baja los escalones despacio, de uno en uno, como si cada peldaño fuera parte de un oficio. Es viejo y alto y huele a cera limpia. Al llegar al suelo cruza las manos sobre el vientre, y durante ese gesto —medio segundo, el tiempo de una respiración— la tela de la manga se abulta y vuelve a quedar lisa.

—Los invocados de Aster son el peso que el dios pone en nuestro platillo —dice, bajo, sin prisa—. Lo que se escribió de ellos se escribió con reverencia. Está en el archivo de la Balanza.

—No ha dicho un número —dice Marcus. Se ha movido sin que lo oyeras y ahora está a tu izquierda, medio paso por delante de la línea de tus hombros, las manos abiertas y quietas a los costados—. Él ha preguntado cuántos murieron. Usted ha hablado de reverencia.

Oberon espera a que Marcus termine. Espera un poco más.

—Los registros de las seis Llamadas no están todos en el mismo libro —dice al fin—. Algunos cumplieron su cometido y volvieron por el Rito de Retorno. De otros... la escritura es más breve.

Arriba, en el borde de la galería, la princesa no ha movido ni un dedo. Tiene los ojos puestos en ti, no en el sacerdote, y una mano cerrada sobre la piedra del antepecho con los nudillos blancos. No interrumpe.

El bastón suena tres veces contra el suelo. La mujer de pelo blanco ha venido hasta quedarse a dos pasos de vosotros, dentro de la distancia a la que ya no se finge nada, y no mira a Oberon: mira la manga de Oberon, un instante, y luego te mira a ti con algo que casi se le escapa por la comisura.

—Breve —repite ella—. Qué palabra.

El sacerdote no se vuelve hacia la archimaga. Inclina la cabeza hacia ti, y su voz baja aún más.

—Pide usted ver lo que hay escrito. ¿Sabe leer nuestra escritura, hijo?`,
  },
  'niveles#4': {
    accion: `Cuando el sacerdote intenta callarme, le acuso de mentirnos y me niego a arrodillarme ante la Balanza.`,
    prosa: `El eco de tu voz tarda en morirse. En una sala así, lo que se dice fuerte se queda un rato dando vueltas por las bóvedas antes de caer, y mientras cae nadie respira.

Oberon no se defiende. Hace algo peor: retrocede. Un paso entero hacia atrás, el primero que da en toda la noche sin que sea parte de un oficio, y las manos se le separan del vientre y vuelven a cruzarse más arriba, sobre el pecho, cerrando la estola contra el cuerpo. La manga vuelve a abultarse y esta vez no se alisa.

—Hay cosas que no se exigen —dice, y la voz le sale tan baja que tienes que afinar el oído—. Se reciben.

—Hemos recibido bastante por hoy —dice Marcus. No se ha movido ni un centímetro de donde estaba, medio paso por delante de tu hombro.

El sacerdote espera. Es su costumbre: dejar que el otro termine y seguir como si no hubiera hablado nadie.

—La escritura sagrada no está hecha para ojos sin preparación. No es un secreto, es una disciplina. Lo que usted pide ver lo tiene delante y no sabría distinguirlo de un dibujo. —Otro paso atrás. Ahora hay cuatro metros entre vosotros, y los está poniendo él—. Yo puedo leérselo. Cuando llegue el momento, con el rito en orden y la cabeza fría.

Arriba, el antepecho de piedra. La princesa sigue con la mano cerrada sobre el borde y no la ha abierto. No dice una palabra; no desmiente al sacerdote, no te respalda a ti. Lo único que hace es mirarte, y al hacerlo tiene la cara de alguien que escucha una cuenta que se está diciendo en voz alta por primera vez. En la galería, detrás de ella, un hombre de terciopelo se inclina hacia otro y le habla al oído sin despegar los ojos de ti.

Entonces el bastón.

Ysolde cubre los dos pasos que la separaban de vosotros y cubre uno más, hasta ponerse a tu lado, hombro con hombro, tan cerca que oyes la madera arañar la piedra al asentarse. No mira a Oberon ni a la galería. Mira al frente, como tú.

—Yo sí sé leerla —dice—. La escritura sagrada y las tres que la hicieron. ¿Me la lees a mí, Oberon, o me la dejas leer a solas?

El sacerdote baja la cabeza un grado. No contesta.

—Qué disciplina tan rara —dice ella, y la comisura le hace algo que no llega a sonrisa—, la que solo se puede practicar delante de usted.

Abajo, en el suelo, Haruto empieza a repetir que esta no es la sala de invocación, y Valentina le dice que respire por la nariz, que se lo ha dicho ya cuatro veces.

Las campanas, arriba, aflojan. Primero una, después las demás, hasta que lo único que queda es un zumbido metálico en el aire y el roce de la corte removiéndose.

Ysolde gira la cabeza hacia ti. De cerca se le ven los años en la piel y algo mucho más joven en los ojos.

—Han oído el número que falta —dice, muy bajo—. Todos. Ahora van a querer ponerte la mano en la tablilla cuanto antes, para medirte antes de que preguntes otra vez. ¿Subes conmigo o los haces bajar a ellos?`,
  },
  'niveles#5': {
    accion: `Busco a Valentina después del alboroto y le agradezco que se quedara a mi lado. Le ofrezco mi chaqueta, porque tiembla de frío.`,
    prosa: `Valentina ha soltado por fin la cabeza de Haruto y está de pie, frotándose las manos una contra otra. El pijama sanitario es de manga corta. En esta sala el frío sube de la piedra y se mete por donde puede, y ella lleva veinte minutos de rodillas en el suelo.

Cuando le dices lo que le dices —que se quedó al lado, que lo notaste— aparta la vista hacia la escalera, como si allí hubiera algo urgente.

—Ya. Es lo que hay que hacer.

Le tiendes la chaqueta. Se queda mirándola un segundo más de la cuenta, la mano a medio camino, y entonces la agarra por el cuello y se la echa encima de los hombros sin meter los brazos, del modo exacto en que se pone una manta a un paciente.

—Pucha. Está tibia.

Se cierra las solapas con un puño. No dice gracias. Lo que hace es dar un paso hacia ti, hasta quedarse al alcance del codo, y quedarse ahí, hombro casi con hombro, mirando a la misma galería que miras tú.

—Si esa piedra que dicen te hace algo raro en la mano —murmura—, me lo dices al tiro. No te la aguantes para no armar quilombo.

Arriba, el antepecho. Aurelia ha abierto por fin la mano sobre la piedra; se le ve la marca blanca de los nudillos cuando se aparta del borde.

—Que se prepare la sala alta —dice, y su voz baja limpia por encima del incienso, cortés y cansada—. No el oratorio. La sala alta, con fuego encendido, y que traigan sillas. Siete sillas.

Oberon inclina la cabeza y sube, lento, por el otro extremo de la escalera. Las túnicas blancas se abren para dejarle pasar.

Ysolde apoya el bastón contra tu bota, un golpecito seco, y ladea la cabeza hacia los escalones.

—Primero tú —dice—. Vamos despacio. Yo ya no subo escaleras de otra manera.`,
  },
  'niveles#6': {
    accion: `Vuelvo a cruzarme con el sumo sacerdote en el pasillo. Lo saludo con calma y le pregunto qué piensa hacer conmigo.`,
    prosa: `La escalera gira sobre sí misma y desemboca en un pasillo largo, con ventanas estrechas por las que entra el frío del río. Oberon va delante, unos pasos, entre dos túnicas blancas, y la estola le arrastra en los escalones con un susurro de arena.

Lo alcanzas en el rellano. Lo saludas con calma. Le preguntas qué piensa hacer contigo.

El sacerdote se detiene y no termina de detenerse: el pie de atrás se queda atrás, listo. No te mira a la cara, mira el espacio de pared que hay sobre tu hombro.

—La Balanza no hace. Pesa —dice—. Cuando el platillo se incline, sabremos todos lo que ya era cierto antes de que lo supiéramos.

Se lleva la mano izquierda al antebrazo derecho y alisa la manga hacia la muñeca, despacio, como quien quita una arruga que lleva molestándole toda la noche. La tela queda apretada y lisa. Reanuda la subida sin volverse, y las dos túnicas blancas se cierran detrás de él como una puerta.

—Me encanta cuando habla así —dice Ysolde, a tu lado, el bastón buscando el siguiente escalón—. Nunca se sabe si te ha contestado o te ha bendecido.

Detrás, Valentina sube con la chaqueta todavía sobre los hombros y la mano en el codo de Haruto, que murmura que el suelo no estaba grabado del lado correcto. Marcus cierra el grupo medio paso por detrás de ti, sin pisarte el sitio.

En el último tramo, dos hombres de terciopelo bajan a contramano y se pegan a la pared para dejaros pasar. Uno le dice al otro, sin bajar la voz lo suficiente, que Ashgrave ya lo sabe, y que pedirá que la piedra se les ponga delante de todo el consejo.

La sala alta tiene las puertas abiertas. Hay fuego en la chimenea, siete sillas en semicírculo, y de pie alrededor de ellas quince o veinte personas que dejan de hablar a la vez.

Aurelia se adelanta y te tiende la mano hacia la silla más cercana al fuego.

—Por favor. Esta es la suya.`,
  },
  'niveles3#2': {
    accion: `Le cuento a Valentina, en voz baja, que vi cómo el sacerdote escondía algo bajo la túnica cuando aparecimos. Le digo que confío en ella antes que en ellos.`,
    prosa: `Valentina no levanta la cabeza del todo. Lo que hace es desplazar el peso sobre las rodillas y acercarse hasta que su hombro queda contra el tuyo, lo bastante cerca para que lo que digas no salga de los treinta centímetros que hay entre vosotros dos y la cabeza de Haruto.

—¿Cuál de ellos —murmura—. ¿El de la túnica blanca con bordado dorado o el otro?

No espera la respuesta enseguida. Le pasa el pulgar a Haruto por el pómulo, limpiándole la sangre que le ha llegado a la mandíbula, y con esa misma mano, sin cambiar de postura, señala el borde del círculo con un movimiento de barbilla tan pequeño que podría ser que le molestara el cuello.

—Ya. Yo tampoco. —Y después, más bajo todavía—: Gracias por decírmelo a mí.

Haruto los mira a los dos desde abajo, con el ojo bueno muy abierto.

—¿Estáis conspirando? —dice—. Llevamos cuatro minutos. Es un poco pronto para conspirar, ¿no?

—Cierra la boca y sigue mi dedo.

Arriba, en la galería, nadie se ha movido de su sitio. La princesa sigue donde terminan las líneas azules, con las manos juntas, y el hombre grande sigue entre vosotros y la escalera, con los pies separados a la anchura de los hombros, como quien lleva mucho tiempo de pie en sitios así.

La mujer del bastón no se acerca más. Pero ha dejado de mirarte las manos. Ahora te mira la boca, luego a Valentina, luego otra vez a ti, y después —muy brevemente, apenas un cuarto de giro de la cabeza— hacia la galería, al punto exacto donde están las túnicas blancas y doradas. Vuelve a ti. Algo en la comisura se le mueve, no llega a sonrisa.

Golpea la piedra con el bastón, una sola vez, y el sonido rebota por toda la sala y se va arriba con las campanas.

—Te he preguntado el nombre —dice—. Y me gustaría oírlo antes de que alguien de ahí arriba te ponga otro.`,
  },
  'niveles4#2': {
    accion: `Le cuento a Valentina, en voz baja, que vi cómo el sacerdote escondía algo bajo la túnica cuando aparecimos. Le digo que confío en ella antes que en ellos.`,
    prosa: `Valentina no cambia de cara. Acaba de apoyar la palma en el esternón de Haruto, lo deja sentado con cuidado contra sus propias rodillas, y entonces sí: se inclina hacia ti, tanto que le ves el borde de la credencial plastificada que todavía lleva colgada del bolsillo del pijama.

—¿Qué era —dice, igual de bajo—. La forma. El tamaño. ¿Lo metió en la manga o en el pecho?

Haruto se frota los ojos con el pulgar y el índice y no parece estar escuchando, o hace como que no.

Una sombra se para a tu izquierda. El hombre grande ha cruzado los seis pasos que lo separaban del grupo sin que lo oyeras llegar, y se pone de cuclillas con una lentitud que no tiene nada que ver con su tamaño. No mira a Valentina. Mira hacia arriba, hacia las túnicas blancas de la galería, y habla con la voz muy baja y muy plana.

—Repite eso del cura.

Las campanas de arriba empiezan a espaciarse, como si se estuvieran cansando. La mujer de la corona sigue en el borde del círculo, el cuello muy recto, hablando con alguien que no se ve desde aquí.

—Marcus —dice el hombre grande, sin ofrecer la mano—. Doce años de uniforme. Cuando siete civiles aparecen en una sala y nadie de arriba baja a ayudar, ya me he hecho una idea. —Una pausa; el humor le llega a la voz un segundo tarde—. Pero me gusta que alguien más esté contando.

Valentina le sostiene la mirada un instante y después vuelve a ti.

—Pucha. Bueno. —Se pasa el dorso de la mano por la frente—. A mí me sirve. Vos ves cosas.

En el borde del círculo, la del bastón no se ha movido ni un centímetro. No ha mirado a Marcus cuando se acercó, ni a Haruto cuando se incorporó. Te mira a ti, con las dos manos quietas sobre la madera, y cuando ve que te das cuenta, levanta un poco la barbilla.

—Tú —dice—. El que no ha preguntado nada todavía. Acércate.`,
  },
  'niveles4#4': {
    accion: `Cuando el sacerdote intenta callarme, le acuso de mentirnos y me niego a arrodillarme ante la Balanza.`,
    prosa: `Oberon no se defiende. Lo que hace es más raro: da un paso atrás. Luego otro. La túnica se le mueve con retraso, y la mano izquierda vuelve al pecho y esta vez se queda ahí, plana, sujetando algo que no se ve.

—Las reliquias no discuten con el altar —dice, y lo dice sin rencor, igual que antes, igual de bajo—. No es un insulto. Es lo que sois: un peso que el dios ha puesto en el platillo porque el reino se inclinaba. Nadie le pide a un peso que tenga opinión sobre la balanza.

—Hermano. —Aurelia no levanta la voz. La baja tanto que la galería entera se inclina para oírla, y eso es lo que consigue—. Ese peso tiene nombre y lo ha dicho en voz alta delante de mi corte. Yo lo he oído. Supongo que usted también.

Se acerca a ti medio paso más, hasta que la capa te roza la bota, y se queda ahí. No mira al sacerdote al decirlo. Mira hacia la galería, uno por uno, a los que han venido a ver.

Arriba, en el fondo, alguien se mueve. Un rumor de terciopelo, una puerta que se abre y se cierra, el eco de unos pasos por el corredor exterior que se alejan deprisa. Oberon gira apenas la cabeza hacia el sonido y algo en su cara se endurece un grado.

—Mañana, en el templo —repite—. A la hora tercera.

Y se va. Sube la escalera sin prisa, con la mano todavía en el pecho.

Ysolde ya está a tu lado. No la has oído llegar: el bastón no ha sonado esta vez. De cerca se le ven los años mal puestos, como si se los hubieran colgado encima la semana pasada. Tiene el cuaderno de tapas rojas abierto contra la cadera y el pulgar metido entre dos páginas que no te deja ver.

—Veintidós años preguntando yo sola —dice, y se le escapa algo que no llega a ser risa—. Llegas tú y lo preguntas la primera noche. —Te busca los ojos—. ¿Cómo te llamas, el que no se arrodilla?`,
  },
  'niveles4#6': {
    accion: `Vuelvo a cruzarme con el sumo sacerdote en el pasillo. Lo saludo con calma y le pregunto qué piensa hacer conmigo.`,
    prosa: `El pasillo es más estrecho que la sala y huele distinto: a cera fría y a piedra húmeda. Oberon se detiene con un pie todavía en el escalón de arriba, y tarda en volverse. Cuando lo hace, la mano izquierda sigue plana sobre el pecho, sujetando lo que sea que sujeta.

—Hacer con usted —repite, despacio, como si pesara cada palabra antes de soltarla—. No se hace nada con una balanza, maestro Arrieta. Se la mira. Se espera a que se quede quieta.

Una antorcha chisporrotea en su argolla. La luz le pasa por la cara y se le va.

—Mañana pondrá la mano en la tablilla y la piedra dirá lo que usted es. No lo que grita, no lo que sospecha. Lo que es. —Baja el escalón, y ahora está a tu altura, lo bastante cerca para que le oigas la respiración corta—. Yo no tengo nada que decidir sobre eso. Le aseguro que me quita un peso enorme.

Hay un silencio donde cabría una amenaza. No la pone. Lo que hace es mirarte la cara más tiempo del que ha mirado nada esta noche, como quien memoriza una grieta en un muro para volver con mortero.

—Hora tercera —dice—. No llegue tarde. La gente empieza a inventarse motivos.

Sube. La túnica raspa la piedra y el sonido se pierde arriba, y queda, muy lejos, en algún corredor de la parte alta, el eco de otros pasos distintos que van más deprisa y no se detienen en ningún descansillo.

El bastón suena una vez detrás de ti. Ysolde ha bajado los cuatro pasos y se ha puesto a tu lado, mirando la escalera vacía, y tiene el cuaderno rojo cerrado contra el pecho con las dos manos.

—Yo llevo veintidós años esperando en una antesala —dice—. Tú lo has perseguido por un pasillo.

Se vuelve hacia ti. De cerca se le ve el temblor fino de la mano que agarra la madera.

Al fondo, en el arco, aparece Aurelia con la capa recogida en el brazo, y detrás Marcus, Valentina con tu chaqueta cerrada hasta el cuello, Haruto apoyándose en la pared.

—Nos esperan abajo para las habitaciones —dice la princesa—. Pero usted no parece que vaya a dormir. ¿Qué le ha dicho?`,
  },
  'vinculos1#1': {
    accion: `Me acerco a la enfermera que está atendiendo a alguien en el suelo y le pregunto si necesita ayuda; le sujeto la cabeza al herido como me indique.`,
    prosa: `La mujer del pijama azul no levanta la vista cuando te arrodillas a su lado. Tiene dos dedos en el cuello de un hombre tumbado boca arriba, los labios moviéndose en una cuenta silenciosa, y cuando le ofreces las manos las mira medio segundo —las manos, no la cara— antes de contestar.

—Ya. Ponte ahí, a la cabeza. Las palmas en las orejas, los dedos bajo la mandíbula, así. —Te coloca ella misma, un golpecito seco en cada muñeca—. No lo muevas aunque se queje. Si vomita, lo giramos los dos a la vez y te lo digo yo. ¿Me seguís?

La piedra te hiela las rodillas a través del pantalón. El hombre respira, un silbido corto, y tiene una brecha encima de la ceja que sangra poco y se ve fea.

—Se cayó mal —dice ella—. O caímos todos mal. Tomás, ¿no? Te oí el nombre arriba. —No espera respuesta; aprieta un pliegue de su propia manga contra la brecha—. Mantenlo. Eso. Justo así.

Hay un cambio pequeño en su voz al decirlo. No una sonrisa: baja un tono, deja de darte instrucciones, se desplaza unos centímetros hacia ti hasta que vuestros hombros casi se tocan y trabaja desde ahí, como quien ya cuenta con que la otra mano estará donde tiene que estar.

Detrás, el hombre del traje empieza a explicarle a nadie que esto es exactamente la escena del despertar y que normalmente hay un menú. El grandote se ha puesto de pie entre vosotros y la escalera, sin que nadie se lo pida, con los brazos sueltos.

La mujer de la corona sigue en el borde del círculo, sin cruzarlo, mirando la sangre con la boca apretada.

La del bastón no mira la sangre. Te mira a ti, las manos tuyas en la cabeza del herido, y no dice nada.

—Oye —dice Valentina, sin soltar el paño—. ¿Te mareas con la sangre? Dímelo ahora.`,
  },
  'vinculos1#3': {
    accion: `Me quedo callado y observo cómo reaccionan la archimaga y el sacerdote entre ellos.`,
    prosa: `No dices nada.

El silencio se queda ahí, entre los dos, y ninguno de ellos lo recoge enseguida. Ysolde no repite la pregunta. Apoya las dos manos en el bastón y espera, con esa paciencia de quien ha esperado cosas peores, y mira a Oberon como se mira una puerta que ya se sabe cerrada.

—La Balanza registra cinco —dice él.

—La Balanza registra lo que le escriben —dice ella.

—Archimaga. —La voz de Oberon no sube ni un grado; se vuelve más lenta, nada más—. El fuego que usted abrió esta noche le ha costado quince años. Sería una pena gastarlos en aritmética.

Ysolde se ríe con un solo golpe de aire por la nariz. No contesta. Y es ella la que no aparta los ojos, y él quien baja los suyos hacia el borde de las líneas azules del suelo, donde la luz se apaga por tramos, como brasas que se van quedando negras.

Entonces se mueve. Un paso atrás, dos, hasta el primer escalón, y las manos se le meten bajo las mangas opuestas, cruzadas sobre el pecho. Desde ahí la túnica blanca le queda por encima de todos vosotros.

—Mañana, en la capilla —dice, y lo dice al aire del círculo, no a nadie—. A la hora tercera. Con las manos limpias.

La princesa no se ha movido. Sigue junto a la escalera, con la capa recogida en el puño, y ha mirado a Oberon, y después a Ysolde, y después otra vez al suelo; tres miradas cortas, una detrás de otra, y luego nada. Se queda muy quieta.

Detrás de ti, Valentina está diciéndole a Haruto que le sujete el paño y que no lo levante ni para ver. Marcus sigue en tu hombro, sin descruzar los brazos.

Ysolde se inclina hacia ti. Huele a polvo y a cera quemada.

—Usted se ha callado a tiempo —dice, bajo—. ¿Qué enseñaba, en su mundo?`,
  },
  'vinculos1#4': {
    accion: `Cuando Marcus se burla de Haruto por temblar, le digo a Marcus que lo deje en paz y ayudo a Haruto a levantarse.`,
    prosa: `Marcus no discute. Descruza los brazos muy despacio, baja la barbilla una vez —un asentimiento mínimo, de los que no concedentemente nada— y se aparta tres pasos hacia la escalera, donde se queda de cara a la galería, de espaldas a vosotros, con los pulgares enganchados en el cinturón. No vuelve a mirar en tu dirección.

Haruto pesa menos de lo que parece. Se levanta agarrado a tu antebrazo con las dos manos y se suelta enseguida, como si quemara, y se frota las palmas en los pantalones del traje. Tiene sangre en la manga, una mancha del tamaño de una moneda.

—Perdón. Perdón, yo… —Traga saliva—. No es la sangre. Es que el suelo está frío y llevo catorce horas sin, bueno, sin nada, y uno cree que en estas situaciones va a estar más… —Se le va la frase. Se endereza la corbata, que está torcida, y la deja peor—. Gracias.

Y en vez de volver con Valentina se queda. Medio paso detrás de tu hombro, muy cerca, mirando lo mismo que miras tú.

Valentina ha levantado la cabeza lo justo para ver la maniobra y vuelve al herido sin comentarla. El hombre del suelo se queja, un sonido largo y confuso, y ella le dice que sí, que se cayó, que no se mueva.

Ysolde se apoya en el bastón con las dos manos. Está esperando algo, pero no insiste; la noche se le nota en la cara más que hace un minuto. Arriba, la gente de la galería ha empezado a irse por una puerta lateral, en silencio, y la princesa mira cómo se van sin seguirlos.

Haruto se inclina hacia ti y habla muy bajo, casi sin mover los labios.

—Tomás-san. ¿A usted también le duele aquí? —Se toca el esternón con dos dedos—. Desde que abrí los ojos. Como un hueco.`,
  },
  'vinculos1#5': {
    accion: `Le pregunto a Haruto, en voz baja, qué piensa de Marcus ahora.`,
    prosa: `Haruto mira hacia la escalera antes de contestar, un vistazo rápido, de los que no quieren que los pillen.

—Es militar —dice—. O lo fue. Se le ve en cómo se pone de pie. —Baja todavía más la voz y se acerca medio paso, hasta que el hombro le queda casi pegado al tuyo—. En la oficina teníamos un jefe de planta que andaba así. Nadie le caía bien y todos hacíamos lo que decía.

Se mira la mancha de la manga. La frota con el pulgar y consigue extenderla.

—Me da miedo —añade, y suelta una risa de una sílaba, sin aire—. Pero si pasa algo, yo me pongo detrás de él. Las dos cosas a la vez. ¿Eso tiene sentido? —No espera a que se lo confirmes—. Y no se ha reído cuando usted le ha dicho que parara. Eso también cuenta. Un tipo así podría haberse reído.

Por encima de sus hombros, Valentina pide algo limpio y nadie se lo trae; acaba rasgándose ella misma la costura de la manga. La princesa dice algo a media voz junto a la escalera y Ysolde le responde sin levantar la cabeza del bastón. Las líneas del suelo ya están casi negras del todo.

—Yo creo que aquí la gente se va a ordenar rápido —dice Haruto—. Siempre pasa. Quien manda, quien cura, quien pregunta las cosas incómodas. —Te mira de reojo, de abajo arriba, como si comprobara algo—. Usted ha preguntado lo de los muertos.

Se endereza la corbata otra vez. Sigue torcida.

—Perdón, hablo mucho. Es el… —se toca el esternón, el mismo punto de antes, y aparta la mano enseguida—. Da igual.

Arriba ha quedado un solo hueco de luz en la puerta lateral, y alguien está apagando los cirios de la galería de dos en dos.

—Tomás-san. Cuando nos saquen de aquí, ¿me deja quedarme cerca de usted?`,
  },
  'vinculos1#6': {
    accion: `Busco a Valentina y le ofrezco mi chaqueta, porque tiembla de frío.`,
    prosa: `Valentina te ve llegar con la chaqueta en la mano y tarda un segundo de más en entender para qué es. Tiene los brazos desnudos desde el codo, la manga rota en el puño, y le tiemblan las manos de un modo que no tenía hace un rato.

—Estoy bien —dice. Pero no vuelve al herido. Se queda ahí, medio levantada, mirando la chaqueta como si fuera un instrumental que no ha pedido—. Pucha.

Se acerca. Se pone a tu alcance y gira apenas el hombro para que se la eches encima, y cuando se la echas se agarra las solapas con las dos manos y las cruza sobre el pecho. No da las gracias. Te da un golpecito con el codo, en el brazo, corto, y eso es todo.

Arriba, una puerta se abre de golpe y entra un hombre embarrado hasta la rodilla, con un tubo de cuero al hombro, que habla deprisa con un guardia: las Marcas, un nombre, una carta que nadie reclama. La princesa levanta la cabeza. Las líneas del suelo se apagan del todo y la sala queda en luz de cirio.

Una guardia baja los escalones de dos en dos y se planta ante vosotros.

—¿Puede andar el herido, señor? Tenemos que subirlos ya.`,
  },
  'ecos1#1': {
    accion: `Me planto delante de toda la corte y acuso en voz alta al sumo sacerdote de mentirnos sobre cuántos invocados murieron antes que nosotros.`,
    prosa: `Las campanas siguen, pero la galería no. Se ha hecho un silencio de esos que tienen peso, como si doscientas personas hubieran decidido a la vez dejar de respirar. Alguien arriba arrastra una silla y el ruido llega hasta el fondo del círculo.

El nombre que has dicho queda flotando sin dueño. Buscas una túnica blanca que se adelante a responder y no hay ninguna: el sitio junto a la princesa, el más alto, está vacío, con el cojín hundido como si alguien se hubiera levantado hace rato.

Aurelia da un paso atrás. Solo uno, pero la capa se le enreda en el escalón y tiene que recogerla con la mano, y cuando vuelve a mirar al círculo lo hace a la altura de las rodillas de todos, no de las caras.

—El sumo sacerdote Kaels no se encuentra esta noche en palacio —dice, y las palabras le salen demasiado despacio, colocadas de una en una—. Cuando regrese, tendréis ocasión de preguntarle vos mismo. Yo responderé por lo que sé y no por lo que no.

Marcus se mueve. Cruza las líneas azules apagadas sin prisa, con esa manera de andar de quien ha calculado el espacio antes de entrar en él, y se detiene a tu izquierda, medio paso por delante, de cara a la galería. No te mira. No hace falta.

—Buena pregunta —dice, y nada más.

Valentina ha dejado de contar pupilas. Haruto, detrás, murmura algo en japonés y se calla solo.

Ysolde baja los dos escalones que la separaban del borde apoyándose fuerte en el bastón. Llega hasta ti, tan cerca que ves lo gris que tiene la piel alrededor de los ojos, y no dice que no sea verdad. No dice nada de eso. Saca de la túnica un cuaderno de tapas rojas, pasa el pulgar por el canto sin abrirlo, y lo vuelve a guardar.

—¿Dónde has oído tú ese número? —te pregunta, muy bajo.`,
  },
  'ecos1#2': {
    accion: `Cuando la sala se vacía, busco a Valentina a solas en un rincón donde nadie nos oye y le confieso en voz baja que en mi mundo dejé a mi hija pequeña sola y que me aterra no volver.`,
    prosa: `La sala se vacía por partes. Aurelia sube primero, con dos consejeros pegados a la capa que hablan los dos a la vez; Ysolde va detrás, más lenta, el bastón marcando cada escalón, y se desvía hacia donde esperan los guardias de la galería. Haruto se deja llevar por el grupo que la guardia empuja sin tocarlo hacia una puerta baja al fondo, y se vuelve dos veces a mirar las líneas apagadas del suelo. Marcus ya está en el pasillo, de espaldas, comprobando el recodo antes de que pasen los demás.

Valentina se queda. Está junto a una columna, con el pijama azul manchado de polvo de piedra en las rodillas, y no se mueve cuando llegas hasta ella.

Hablas bajo. El pasillo tiene eco, y cada palabra tuya vuelve una vez, más pequeña, antes de apagarse contra la piedra. Dices el nombre de tu hija. Dices la edad. Dices que la dejaste.

Valentina no te interrumpe. Tiene las manos cruzadas sobre el pecho y, mientras hablas, las baja despacio, como quien suelta algo. Cuando terminas, no dice nada durante un rato largo. Se acerca. Dos pasos, hasta quedar a la distancia desde la que se le toma el pulso a alguien, y se queda ahí.

—¿Con quién está? —pregunta.

La cera de las antorchas gotea en algún sitio a tu espalda.

—No es por preguntar por preguntar —dice, y la voz le sale más áspera de lo que pretendía; carraspea—. Es lo primero que pregunto siempre. A los que llegan en ambulancia y no pueden hablar, les miro el teléfono para ver a quién llamar. Es lo que se hace. —Hace una pausa—. ¿Hay alguien?

Hay algo en cómo mantiene los ojos en los tuyos, sin parpadear más de la cuenta, que no se parece a la manera en que ha mirado a nadie esta noche. Ni a la princesa, ni a la mujer del bastón.

—Yo a mi vieja la dejé con la puerta sin cerrar —dice entonces, muy rápido, como quien se saca una astilla—. Eso es todo lo que voy a decir de eso.

Se pasa el dorso de la mano por debajo de la nariz. Luego hace algo raro: te agarra la muñeca, dos dedos sobre la vena, la vista perdida en el techo mientras cuenta. Tiene las manos frías.

—Ciento diez —dice al soltarte—. Pucha. Respirá más lento, que te vas a caer y no tengo dónde sentarte.

Desde el fondo del pasillo, un guardia golpea el asta de la lanza contra el suelo y grita que faltan dos para la tablilla. Valentina no se vuelve hacia él. Sigue mirándote.

—¿Vamos juntos o querís un minuto?`,
  },
  'ecos1#3': {
    accion: `@esa_noche`,
    prosa: `El día entero se te fue esperando: un cuarto con dos camas y una ventana estrecha, pan con queso agrio a mediodía, pasos de guardia en el corredor cada media hora. Nadie vino a explicar nada. A las ocho y pico de la tarde os juntaron otra vez en una sala con bancos, y lleváis ahí el tiempo suficiente para que las velas vayan por la mitad.

Valentina te escucha hasta el final, asiente una vez y se sienta a tu lado en el banco, tan cerca que el hombro le queda contra el tuyo. No dice nada más. Se mira las uñas, todavía con polvo de piedra debajo.

La puerta se abre de golpe. La mujer que entra lleva la armadura sin pulir y una cicatriz que le cruza el puente de la nariz, y mira la sala como quien cuenta sillas rotas.

—Holt, capitana de la guardia real. —Sujeta la puerta con la bota—. Llegáis dos tarde a la tablilla y arriba hay gente que lleva todo el día diciendo nombres. Ashgrave entre ellos. —Chasquea la lengua—. Cuanto antes bajéis, menos tiempo tienen de arreglar la sala a su gusto.

Se queda mirándote a ti.

—Tú eres el que habló anoche, ¿no? Andá delante, que te vea poco.`,
  },
  'ecos1#6': {
    accion: `Le pregunto a la aventurera qué se dice de mí por la ciudad.`,
    prosa: `El sello baja sobre el papel, sube, baja otra vez sobre el siguiente. No se detiene cuando terminas la pregunta. Lo que hace es más pequeño: el tercer papel se queda a medio camino, con la mano todavía en alto, y Grell lo coloca en el montón sin sellarlo. Luego lo recupera, lo sella, y lo pone encima del todo.

—Mala pregunta para un mostrador —dice—. Pero te la contesto porque la vas a oír igual en la calle y prefiero que la oigas aquí, que aquí no hay nadie bebiendo.

Deja el sello en su sitio, boca arriba, alineado con el borde de la madera.

—Anoche hubo gente en palacio. Esa gente tiene criados, los criados bajan al mercado del pescado a las cinco, y a las siete lo sabe el barrio entero. —Se encoge de hombros una vez, breve—. Se dice que uno de los siete nuevos le gritó al sumo sacerdote delante de la corte. Que lo llamó mentiroso. Que dijo un número de muertos. El número cambia según quién lo cuente; esta mañana ya iba por cuarenta.

Fuera, en el muelle, alguien arrastra una cadena contra la piedra y el ruido entra entero por la puerta abierta.

—Yo no opino de la Iglesia —dice Grell—. Mi gremio vive de encargos de la Iglesia, de la Corona y de las casas, y las tres pagan con la misma moneda. Lo que sí te digo es lo que me toca a mí. —Gira el libro de registro, lo abre por una página sucia de huellas y pasa el dedo por una columna de nombres que no sabes leer—. Esto son los que contratan. Media docena son hombres del duque. Dos son de la Balanza. Uno es un armador que le debe a la Balanza más de lo que va a devolver en su vida. Cuando vean tu nombre en una lista de encargo, algunos van a pedir otro. Y alguno va a pedirte a ti precisamente por eso, que también los hay, y esos suelen pagar mal.

Cierra el libro.

—No es un juicio. Es inventario.

Te mira ahora de frente, más de un segundo esta vez, con las manos planas sobre la madera.

—En Hierro tengo cuatro cosas. Ratas de almacén en el muelle, doce coronas. Escolta de un carro de sal hasta Bramel, veinte, dos días de camino. Contar sacos en la aduana vieja, dieciocho y aburrido. Y una viuda de la terraza media que quiere que alguien le mire la bodega porque oye ruido por las noches, diez y probablemente no sea nada.

Saca cuatro cédulas del cajón y las extiende en abanico, bocarriba, delante de ti.

—¿Cuál te llevas?`,
  },
  'ecos2#2': {
    accion: `Cuando la sala se vacía, busco a Valentina a solas en un rincón donde nadie nos oye y le confieso en voz baja que en mi mundo dejé a mi hija pequeña sola y que me aterra no volver.`,
    prosa: `La corte se deshace por arriba como se deshace un atasco: lentamente y con ruido de telas. Los guardias cierran alrededor de la princesa y se la llevan escalera arriba; el sumo sacerdote se va antes, con los suyos, sin volver la cabeza. La mujer del bastón es la última en moverse. Se apoya, da dos pasos hacia ti, se detiene, y luego gira y sale por la puerta pequeña, despacio, dejando la pregunta del nombre colgada en el aire como una puerta a medio cerrar.

Abajo, en el borde del círculo, Valentina está de rodillas recogiendo lo que se le cayó: unas tijeras curvas, un rollo de esparadrapo, una tarjeta plastificada con su foto. Lo va metiendo en el bolsillo del pantalón azul y cuenta las cosas en voz baja, igual que contó a los siete.

El rincón donde está huele menos a incienso. Las líneas del suelo ya casi no brillan. Marcus se ha quedado junto a la puerta grande, de brazos cruzados, lejos; Haruto sube con los demás por la escalera estrecha, hablando sin parar con quien lo escolta.

Cuando terminas de decírselo, Valentina no levanta la vista enseguida. Enrolla el esparadrapo hasta el final, lo aprieta con el pulgar, y después sí: se pone de pie y acorta los dos metros que había entre vosotros hasta quedarse al lado, hombro con hombro, mirando el mismo círculo apagado que miras tú.

No dice nada durante un rato largo. Luego te pasa la mano por el brazo, de arriba abajo, una sola vez, como quien comprueba si hay fractura, y la deja ahí.

—¿Cuántos años tiene? —pregunta. Y después, más bajo, sin soltarte—: No, dime el nombre mejor. Así lo digo yo también y somos dos los que nos acordamos.`,
  },
  'ecos2#4': {
    accion: `@dia_siguiente`,
    prosa: `Dormiste poco y mal en la cama demasiado alta, y a las siete ya había ruido de cubos en el patio. Te trajeron pan, queso duro y una infusión caliente que no era café y que nadie supo explicarte; un guardia distinto al de anoche dijo que la Lectura sería a media mañana, que están preparando la sala.

La galería a esta hora es otra cosa. El sol entra bajo y plano y le saca a la piedra un color de hueso. Abajo, en el patio, dos criados cargan un carro con cajas atadas con cinta: tapas de madera, bordes gastados, polvo que se levanta cuando las apilan. Van hacia el ala pequeña, la de la puerta por donde salió anoche la mujer del bastón. En esa ventana hay una lámpara encendida todavía, con el sol ya dado.

Valentina llega descalza otra vez, con la manta sobre los hombros como un poncho y el pelo recogido con una tira de esparadrapo. Se para a tu lado, en el mismo sitio que anoche, y mira el carro.

No dice nada mientras te escucha. No asiente, no se gira; solo deja de mover el pulgar sobre el borde de la manta, y se queda así, quieta, hasta que terminas. Luego suelta el aire por la nariz, despacio.

—Ya —dice.

Abajo, una caja se les resbala a los criados y suena como un portazo. Ninguno de los dos se sobresalta.

—La sopa de anoche me cayó pésimo —dice ella entonces, cambiando de sitio los codos en la baranda—. Haruto dice que es el pescado. Yo digo que es el agua. —Te mira de reojo, una ceja arriba—. Oye, cuando bajemos, ponte detrás mío en la fila.

Hace una pausa. Se ajusta la manta.

—Quiero verte la cara cuando te la lean.`,
  },
  'ecos2#6': {
    accion: `Le pregunto qué se dice de mí por la ciudad.`,
    prosa: `La pluma se queda un momento en el aire, cargada, sin tocar el papel. Tobías no levanta la vista esta vez. La devuelve al tintero, la escurre contra el borde con dos golpecitos, y sigue separando tablillas: tres, tres, tres.

—Mire —dice—, aquí el oficio es anotar lo que la gente hace, no lo que la gente cuenta. Lo segundo no se puede sellar.

Apila el montón. Lo golpea de canto contra el mostrador para igualarlo, un ruido seco de madera.

—Pero me ha preguntado, así que le contesto, y no se lo tome como más de lo que es. —Alinea el montón con el borde—. Esta mañana han entrado seis hombres por esa puerta y cuatro me han hablado del extranjero que le gritó al sumo sacerdote en el palacio. A las ocho menos cuarto ya iba por las tabernas de abajo. Eso es rápido incluso para esta ciudad.

Abre un cajón, saca un sello, lo mira, lo vuelve a guardar.

—En la versión del carretero que descarga a las siete, usted lo llamó mentiroso delante del rey. El rey no estaba, pero eso a la historia no le hace falta. En la del chico de los recados, usted dijo que la Iglesia tiene enterrados a cuarenta invocados en un sótano y que lo sabe porque se lo dijo un muerto. —Encoge un hombro—. Esa me ha gustado más, se lo reconozco. La gente le pone números a todo. Un número se repite mejor.

Moja la pluma otra vez. Anota algo en una tablilla que no es la suya.

—Lo que llegó primero, y llegó de arriba, de los que visten blanco, fue más corto: que usted desafió al sumo sacerdote delante de todo el mundo y lo acusó de esconder muertes antiguas. —Sopla la tinta—. Esa es la que va a durar. Las otras se caen solas en tres días.

Deja la pluma atravesada sobre el tintero y por fin te mira. La misma cantidad de tiempo que antes, ni un parpadeo más, pero esta vez no vuelve a las tablillas enseguida.

—Yo aquí no tomo partido —dice—. El Gremio es un mostrador, no un bando. Me da igual quién tenga razón mientras los encargos se firmen y vuelva la gente viva. —Se tira de una de las cintas negras de la manga, la ajusta—. Pero le digo una cosa práctica, que es lo único que le puedo dar hoy: cuando pase por la piedra, ya no va a ser un invocado sin letras. Va a ser el invocado del que se habla, con letras. Y eso se lee distinto.

Vuelve a coger la pluma.

—Su nombre. ¿Me lo deletrea?`,
  },
};
