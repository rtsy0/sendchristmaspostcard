import type { LocaleCopy } from "./types";
export default {
  title: "Postales de Navidad para enviar por correo",
  lead: "Elige un diseño navideño o sube tu foto. Imprimimos tu postal con una dedicatoria personal y la enviamos a España o al extranjero.",
  price: "Precio por postal a Europa, con impresión y franqueo incluidos",
  cutoff: "Para que sea probable que llegue a España antes de Navidad, haz el pedido como muy tarde el",
  action: "Crear mi postal de Navidad", designs: "Elige un diseño", faqTitle: "Preguntas frecuentes",
  faq: [
    ["¿Puedo usar una foto propia?", "Sí. Sube la foto, elige el encuadre y escribe tu felicitación en el reverso."],
    ["¿Puedo revisar la postal antes de pagar?", "Verás las dos caras de la postal antes de pasar al pago con Stripe."],
    ["¿Puedo enviarla a más de una persona?", "Puedes añadir hasta 25 direcciones por pedido y personalizar el mensaje para cada destinatario."],
    ["¿Se garantiza la entrega antes de Navidad?", "El presupuesto indica las fechas recomendadas para cada destino. Los plazos de entrega son estimados."],
    ["¿Puedo cancelar mi pedido?", "Sí. Mientras la postal no haya pasado a imprenta, puedes cancelar el pedido desde su página y te devolvemos el importe íntegro."],
  ],
} satisfies LocaleCopy;
