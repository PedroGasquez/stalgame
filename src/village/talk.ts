// What the residents of Vila Retalho say. Pure: the facts come from outside, and so does the luck.
import type { PlaceId } from './map';

export const NAMES: Record<PlaceId, string> = {
  dedal: 'Mestre Dedal',
  alfinete: 'Dona Alfinete',
  retros: 'Seu Retrós',
  mural: 'Mural',
  portao: 'Portão do Vale',
  botao: 'Botão',
  fita: 'Vó Fita',
  bulim: 'Bulim Manso',
};

/** What the hero has done, as far as the gossip goes. */
export type Facts = {
  /** Times the village was entered, this one included. */
  visits: number;
  kingBeaten: boolean;
  /** Some weapon is at the top. */
  maxed: boolean;
  last: 'won' | 'lost' | null;
  canForge: boolean;
  canSew: boolean;
  /** Some card has a spare copy. */
  spare: boolean;
};

type Topic = (facts: Facts) => boolean;
const beaten: Topic = (f) => f.kingBeaten;
const maxed: Topic = (f) => f.maxed;
const won: Topic = (f) => f.last === 'won';
const lost: Topic = (f) => f.last === 'lost';
const forge: Topic = (f) => f.canForge;
const sew: Topic = (f) => f.canSew;
const spare: Topic = (f) => f.spare;

type Voice = {
  /** On the first visit, what the service is for. */
  intro?: string[];
  always: string[];
  news: [Topic, string][];
};

const VOICES: Partial<Record<PlaceId, Voice>> = {
  dedal: {
    intro: [
      'Sou o Mestre Dedal. Aqui eu martelo a sua arma, e ela bate mais forte para sempre.',
      'Até o +4 não tem erro. Depois pode falhar e perder um nível, mas quebrar, nunca.',
      'Traga sucata. Mais adiante vou querer retalhos também.',
    ],
    always: [
      'Fui dedal a vida toda. Agora sou eu que dou as marteladas. Reviravolta!',
      'Arma boa a gente conhece pelo som. A sua está fazendo “tlec”.',
      'Nunca quebrei arma de ninguém. Já quebrei três bigornas, mas arma, não.',
      'Se falhar, a culpa é do vento. Aqui dentro. No sótão. Pois é.',
      'Bata antes, pergunte depois. No ferro, claro. Em gente, não.',
      'Eu martelo, você torce. Cada um com o seu serviço.',
    ],
    news: [
      [forge, 'Estou ouvindo sucata chacoalhar no seu bolso. A bigorna também ouviu.'],
      [maxed, 'Uma arma no talo! Já posso me aposentar. Mentira, não posso.'],
      [beaten, 'Derrubou o Rei? Então a martelada foi boa. A minha, no caso.'],
      [lost, 'Apagou a lanterna? Acontece. Um nível a mais teria ajudado, hein.'],
      [won, 'Voltou inteiro e a arma também. Os dois de parabéns.'],
    ],
  },
  alfinete: {
    intro: [
      'Dona Alfinete, muito prazer. As cartas que você acha ficam no álbum, aqui comigo.',
      'Carta encaixada vale na partida. São 2 espaços, e eu costuro o 3º e o 4º.',
    ],
    always: [
      'Fique parado. Ah, você não é uma barra de saia. Desculpe, é o costume.',
      'Costuro espaço de carta, rasgo de calça e coração partido. Este último é mais caro.',
      'Quem guarda, tem. Quem encaixa, usa. Quem perde, chora no meu ateliê.',
      'Sua roupa está um escândalo. Volte sempre, que eu finjo que não vi.',
      'Ponto atrás é o segredo. Da costura e da retirada.',
      'Já achei um botão do século passado no meio do álbum. Devolvi? Não devolvi.',
    ],
    news: [
      [sew, 'Você já pode pagar um espaço novo. Minha agulha está coçando.'],
      [beaten, 'O Rei Guarda-Roupa caiu? Que desperdício de tecido. E que alegria!'],
      [lost, 'Voltou amarrotado. Uma carta bem encaixada segura as costuras.'],
      [won, 'Resistiu até o fim! Eu sabia. Não sabia, mas torci.'],
      [maxed, 'Arma no máximo e a roupa assim? Prioridades, meu bem.'],
    ],
  },
  retros: {
    intro: [
      'Seu Retrós, ao seu dispor! Carta repetida é retalho na certa, e eu troco.',
      'Só levo o que sobra: a encaixada e a última cópia ficam com você.',
      'Retalho serve para a forja e para a costura. Negócio bom para os dois.',
    ],
    always: [
      'Tenho carretel de todas as cores, menos a que você quer. Essa acabou ontem.',
      'Um retalho na mão vale mais que dois embaixo do armário.',
      'Meu bisavô era um novelo. Não gosto de falar nisso: a história é enrolada.',
      'Aqui não tem fiado. Fio tem. Fiado, não.',
      'Promoção: leve nenhum e pague nenhum. Vende que é uma beleza.',
      'Perdi o fio da meada. Não, sério, alguém viu? Era azul.',
    ],
    news: [
      [spare, 'Psiu! Vejo cartas repetidas. Vamos conversar de negócios?'],
      [beaten, 'Quem venceu o Rei merece desconto. Infelizmente, eu não dou desconto.'],
      [lost, 'Perdeu lá fora? Aqui você só perde carta repetida.'],
      [won, 'Voltou vitorioso e de bolsos cheios. Meu tipo favorito de gente.'],
    ],
  },
  botao: {
    always: [
      'Tenho quatro furos! Os outros botões só têm dois. Morram de inveja.',
      'Quando eu crescer, quero ser fivela.',
      'Caí da camisa em mil novecentos e bolinha. Melhor dia da minha vida!',
      'Sabe contar até dez? Eu conto até cinco, duas vezes.',
      'Rolei a praça inteira hoje. Duas vezes. Estou tonto. De novo!',
      'Você enfrenta criatura de verdade? E eles deixam?',
    ],
    news: [
      [beaten, 'Você ganhou do Rei! Me ensina? Eu dou um furo meu.'],
      [won, 'Ouvi dizer que você aguentou tudo! Eu não aguento nem um espirro.'],
      [lost, 'A lanterna apagou? Eu durmo com a minha acesa. Não conta pra ninguém.'],
      [maxed, 'Sua arma brilha! Posso lamber? Não? Tá bom.'],
    ],
  },
  fita: {
    always: [
      'Medi a praça: deu muito. Medi de novo: deu bastante. Confere.',
      'Não sou fofoqueira, meu bem. Só meço a vida dos outros.',
      'Sabe o Retrós? Diz que tem 50 metros. Tem 12. Eu medi.',
      'No meu tempo, um palmo era um palmo. Hoje cada um tem o seu.',
      'O poço é um carretel. Ninguém sabe onde a linha acaba. Nem eu, e olha que medi.',
      'Você cresceu meio centímetro. Ou fui eu que encolhi na lavagem.',
    ],
    news: [
      [beaten, 'O Rei media três armários de altura. Agora mede um monte no chão.'],
      [lost, 'Soube que apagaram a sua lanterna. Soube em 3 segundos. Cronometrei.'],
      [won, 'Aguentou até o fim lá fora! Medi cada minuto daqui.'],
      [maxed, 'Arma +10: do tamanho da sua teimosia. Essa eu não consigo medir.'],
      [sew, 'A Alfinete está de agulha na mão perguntando de você. Só avisando.'],
    ],
  },
  bulim: {
    always: [
      'Buli! (Ele parece feliz em ver você.)',
      'Bu... li... (Um bocejo pequeno, com cheiro de gaveta.)',
      'Buli buli! (Ele jura que nunca mordeu ninguém. Hoje.)',
      '(Ele mostra um fiapo que achou. É o tesouro dele.)',
      'Bulim! (Pelo jeito, é o nome, o sobrenome e a opinião dele.)',
      '(Ele gira duas vezes e senta em cima do seu pé.)',
    ],
    news: [
      [beaten, 'BULI! (Desde que o Rei caiu, ele dorme de barriga para cima.)'],
      [lost, '(Ele encosta em você, quietinho, até a lanterna parecer mais quente.)'],
      [won, 'Buli-buli! (Uma dança curta e sem ritmo, em sua homenagem.)'],
      [spare, '(Ele aponta para a banca do Retrós e depois para o seu bolso.)'],
    ],
  },
};

export const LINES = Object.values(VOICES).flatMap(({ intro = [], always, news }) => [
  ...intro,
  ...always,
  ...news.map(([, line]) => line),
]);

export function createTalk(random: () => number = Math.random) {
  const last = new Map<PlaceId, string>();
  /** Who already spoke in this page. */
  const met = new Set<PlaceId>();

  return {
    /** What is said this time: one line, or the explanation of a service in two or three. */
    say(who: PlaceId, facts: Facts): string[] {
      const voice = VOICES[who];
      if (!voice) return [];
      const first = !met.has(who);
      met.add(who);
      if (first && facts.visits <= 1 && voice.intro) {
        last.set(who, voice.intro.at(-1)!);
        return voice.intro;
      }
      const news = voice.news.filter(([topic]) => topic(facts)).map(([, line]) => line);
      // The news come first, the first time; afterwards they mix with the rest.
      const all = first && news.length ? news : [...news, ...voice.always];
      const pool = all.filter((line) => line !== last.get(who));
      const from = pool.length ? pool : voice.always.filter((line) => line !== last.get(who));
      const line = from[Math.floor(random() * from.length)];
      last.set(who, line);
      return [line];
    },
  };
}
