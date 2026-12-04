import type { LocaleCopy } from "./types";
export default {
  title: "Postais de Natal enviados pelo correio",
  lead: "Escolha um desenho ou carregue uma fotografia sua. Imprimimos o postal com a sua mensagem e enviamo-lo para Portugal ou para o estrangeiro.",
  price: "Preço por postal para a Europa, com impressão e portes incluídos",
  cutoff: "Para uma entrega provável em Portugal antes do Natal, encomende até",
  action: "Criar o meu postal de Natal", designs: "Escolher um desenho", faqTitle: "Perguntas frequentes",
  faq: [
    ["Posso enviar um postal com uma fotografia minha?", "Sim. Carregue a imagem, ajuste o enquadramento e escreva a sua mensagem no verso."],
    ["Posso ver o postal antes de pagar?", "Pode verificar a frente e o verso antes de seguir para o pagamento através da Stripe."],
    ["Posso enviar para várias moradas?", "Cada encomenda pode ter até 25 destinatários. Pode escrever uma mensagem diferente para cada pessoa."],
    ["Vai chegar antes do Natal?", "O orçamento mostra a data recomendada para cada destino. Os prazos dos correios são estimativas."],
    ["Posso cancelar a encomenda?", "Sim. Enquanto o postal não for para impressão, pode cancelar a encomenda na página do pedido e recebe o reembolso total."],
  ],
} satisfies LocaleCopy;
