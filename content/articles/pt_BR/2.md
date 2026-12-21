---
title: A LLM está me deixando cego?
date: 2026-12-21
updated: 2026-12-21
summary: "Quase quatro meses programando com IA: o que ganhei, o que perdi e quais decisões não abro mão de tomar"
author: Rafael Correia
---
Eu tinha evitado mexer com IA como código por muito tempo. Na verdade, eu já tinha usado _Copilot_ no trabalho e outras IAs gratuitas para gerar pedaços de código, mas até trocar de empresa em março eu não tinha usado o Claude Code. Não tinha ainda entendido o que era pedir uma aplicação inteira e ela ser gerada. Quando comecei na nova empresa, eu entrei de cabeça em um projeto de segurança que dependia de desenvolver uma aplicação do zero. Algo que eu só cogitaria em outras épocas contratando um número fechado de horas com uma fábrica de software. Era um sistema para gerenciar controles de segurança de uma forma mais arquitetural e deve ter demorado uma semana para ter uma versão agradável. A infra da empresa ajudou. Ela já estava preparada para criação de recursos e _deploy_ com muita rapidez. O processo de mudança era tratado como uma evidência na PR, não em um fórum de mudanças. Fiquei impressionado, e aos poucos foi _caindo a ficha_. Eu nunca imaginei que IA chegaria nesse nível. Eu lembro em 2008 tendo aula de Arquitetura de Sistemas Operacionais e o professor (que já tinha sua idade) dizer sobre Inteligência Artificial forte e Inteligência Artificial fraca. Algo como a fraca ser o que já existia em 2008 e sempre existiu, e a forte como algo que só filmes de ficção científica entregavam.

Ver uma máquina desenvolvendo código para ela mesma foi "assustador". Assustador no sentido "a que ponto chegamos". Em nenhum momento eu senti que algo dali para frente seria impossível de se fazer, em termos de código. Era uma questão de controle da própria IA. Há um ano eu estava sendo contra usar IA para certas avaliações de segurança e agora pensava nas possibilidades.

O sistema, idealizado por minha chefe, trabalhava com algo que comecei a tratar recentemente como "Controle Normalizado" em uma Metodologia de Segurança que comecei a esboçar. A ideia de que em todas as áreas de segurança existe um "requisito" que não é de fato um requisito, mas uma definição da própria empresa sobre como entregar um conjunto de requisitos de outros frameworks. Logo, isso poderia ser utilizado até para controlar a própria IA. Se eu tenho a definição do que pode ou não pode em segurança, a própria IA poderia implementar da forma que eu queria.

A ideia era doce. Apresentamos para a diretoria, que gostou. Na reunião, um cara disse algo sobre como o nosso sistema era maior do que a gente mesmo percebia - era um sistema de _harness_. Queríamos tratar de regras centralizadas tanto em processos padrão da segurança, quanto para tentar orientar agentes de IA. Mas isso poderia ser para qualquer regra.

Essa palavra ficou na minha cabeça. _Harness_.

Em um dia do final de agosto ou início de setembro, eu decidi usar LLM para programação. Sabia que teria que pagar e entregar meus dados para alguém processar. Tinha definido que ia criar um ambiente completo de automatização com IA assim que as LLMs rodassem localmente. Doce ideia. Não deu para esperar. Parecia que o mundo tava avançando e eu não. Eu sabia que tinha capacidade de me aprofundar no assunto, mas não sabia o quanto a forma que escolhi para me aprofundar seria péssima.

Eu tinha visto um vídeo do Teclas sobre uma pessoa que tinha tentado sair tecnologicamente dos EUA e eu tava com isso na cabeça. Diria que minha confiança em serviços americanos se perdeu por questões políticas, e eu já tinha um certo medo de quanto minha vida estava pendurada em poucos serviços. Minha gota d'água foi quando meu Windows 11, que usava a contragosto pela atrasada desculpa de precisar jogar, tinha dado a segunda tela azul em pouco tempo. A segunda eu não consegui resolver e migrei, de volta, para o Linux, como sistema operacional principal. Usei bastante Arch Linux na época da faculdade, no trabalho já usava Mac (e consequentemente _bash_/_zsh_) e ficava cada vez mais insuportável aturar como o Windows seguia em seu desenvolvimento. Migrar foi um alívio.

No Linux eu sentia mais liberdade de testar as coisas e decidi apontar o Claude Code para a API do DeepSeek. Não sei se cheguei nessa conclusão sozinho, ou se perguntei para outra IA, mas fiquei impressionado que a DeepSeek fornecia uma API compatível com o Claude Code. Se você não entende muito bem desse mundo, o Claude Code é a ferramenta que comunica com os modelos da Anthropic, a fabricante, por padrão. Com a DeepSeek aceitando como o Claude Code fala, dava para usar a ferramenta, gratuita, com o modelo, barato.

A diferença era gritante. Por token, a Anthropic cobrava 15x mais do que a DeepSeek. Era simples a matemática.

Comecei a usar.

Nesse dia, eu sentei ao desktop e escrevi me apresentando para a LLM. Criei uma pasta (não lembro o nome original) e falei em que eu trabalhava e o tipo de conhecimento que eu tinha. Iniciei usando a IA para estudar como organizaria meus segredos e meus arquivos de configuração. De tudo aqui, talvez isso tenha sido minha base mais sólida. Iniciar o processo jogando todas as variáveis de ambiente importantes que eu usava no ambiente com _age_ e _sops_ (que não conhecia até então) fez eu aumentar a separação entre minha máquina e a IA. Não que ela não pudesse explodir tudo por dentro. Mas de certa forma eu me preocupava mais com vazamentos acidentais. Eu não ia rodar IA em qualquer repositório e por trabalhar com segurança já era meio paranoico. Dali, fui para um servidor da _Oracle_ (que mesmo sendo estadunidense permitia escolher servidores na Europa) e tinha um plano gratuito. Subi o servidor mais pela economia do que pela necessidade. Sinceramente, nem precisava. Não lembro o que rodei nesse servidor.

>
> Dá para saber. Era o infra-01, uma máquina ARM do plano gratuito da Oracle (2 núcleos, 12 GB, em Frankfurt). Pelo código, ela tinha dois usos:
>
> 1. Servidor pessoal, com pouca coisa dentro:
> - LanguageTool: um corretor de gramática próprio, para o texto não ir para o serviço de terceiros.
> - Caddy: a porta de entrada, que servia também uma página inicial.
> - Tailscale: o acesso era só pela sua rede privada, sem porta aberta na internet.
>
> 2. Claude Code pelo celular: a máquina ficava sempre ligada e você entrava nela pelo telefone para continuar as sessões. O registro dela no bill diz exatamente isso.
>
> O Nextcloud e o cofre de senhas aparecem como planos para essa máquina, mas não estão no compose.yaml da versão final.
>
> Ela saiu do ar em 16/09, e o código foi apagado do Redemoinho em 30/11. Ainda está no histórico:
>
> Git -C ~/Repos/redemoinho show 0b417fdb^:hosts/oracle/README.md

_NOTA: Ainda me impressiono com a velocidade que respostas são dadas, não importando a relevância da questão. E eu ainda não sabia que existe o /remote-control do Claude. Talvez o meu antigo método seja mais seguro._

Pouco tempo depois fui atingido por uma ideia.

Meu objetivo era tentar fazer um ambiente personalizado emergir a partir de uma sequência de boas decisões, como se uma boa decisão seguida da outra só pudesse gerar uma boa decisão. Nessa altura, no trabalho, eu já xingava o Claude de todas as formas possíveis. Odiava como ele salvava as coisas, como a memória de máquina, de repositório, _README_ e qualquer outro _markdown_ pareciam um emaranhado de texto que a IA processava e vomitava decisões aleatórias. Obviamente não era assim: havia um sistema emergindo desse caos. Mas a sensação de "deixa comigo, confia" que o Claude passava me irritava. Eu tinha que tomar o controle de alguma forma. Sabia que queria usar a IA para desenvolver coisas para mim, mas sabia que eu queria definir muita coisa, principalmente de segurança, e não sabia como ela me respeitaria.

Essa pasta era a ideia de tudo em uma pasta (que depois se tornou o Redemoinho, que explico no futuro). Eu teria um controle de documentos, configurações de aplicações (como o _.zshrc_) em uma única pasta. Também poderia ter controle de servidores e outras possibilidades. Numa sequência de empolgação fui entrando cada vez mais fundo até entender que eu queria um _bootstrap_. Eu queria ter um programa que iniciasse essa pasta e que fosse um binário único. Que esse binário fosse uma interface entre a IA e minha máquina. Que também criasse os diretórios de forma organizada. Que soubesse colocar os assuntos que eu queria dentro da pasta Biblioteca. Que me ajudasse a resolver os problemas do dia a dia que eu sofria usando tecnologia. Foi a catarse conjunta das inúmeras coisas que tentei fazer que demandavam muito tempo de desenvolvimento e eu desistia no caminho. E eu tava com preguiça, de verdade. Eu já não era a pessoa que amava programar, por mais que na empresa anterior eu tivesse desenvolvido diversos sistemas em Python. Às vezes só queria ver uma ideia transformada em execução de máquina, sem o processo.

Foram meses de tentativas ruins salpicadas de tentativas boas. Percebi o quão fácil é seguir cegamente a IA e decidir implementar funções que já estão maduras em outros lugares há muito tempo. Até mesmo a própria estrutura do Linux de pastas da _home_ (como _Documents_, _Desktop_ e _Downloads_) eu parecia estar tentando reescrever.

Primeiro, veio o _Bill_. Era contra antropomorfizar IA, mas a ideia de _bootstrap_ só me fazia lembrar do personagem _Bootstrap Bill_. Em pouco tempo o projeto estava completamente desorganizado, com IA delirando frequentemente. Tudo por uma sequência de regras minhas, ditadas por mim, que eu havia salvado sem validar direito, achando que a IA me entenderia e colocaria as coisas nos lugares corretos, usando o conhecimento adequado quando fosse mais propício, entendendo e resolvendo minhas contradições como humano. Ilusão.

Desisti do _Bill_ e comecei o _AT_. Iniciei com uma proposta de decisões arquiteturais organizadas, com hierarquia (como constituição, leis federais, leis estaduais). Uma plataforma de produtividade maior e mais complexa que o _Bill_, ainda sem saber a que se propunha. Não parecia uma suíte de escritório, nem uma interface de IA com a máquina, nem um assistente pessoal. Era um emaranhado de funcionalidades sem um propósito definido. Atirava muito longe, e acertava muito mal. Mas algumas coisas deram certo. Amei gerar com IA temas web. Fiz tema com cara de _Orkut_, de _MSN_, gótico e parecido com _Kindle_. Usei o _Jev_ pouco tempo depois do lançamento para esboçar um chatbot apoiado por _NLU_ e lista fechada de opções que funcionou muito bem.

Aí eu percebi que havia perdido totalmente a noção do que eu queria. Tinha perdido a noção de que eu mesmo não seria usuário daquele sistema, que a manutenção dele havia se tornado cara demais, e para fora, possivelmente ele não teria relevância nenhuma. Uma das funcionalidades que eu mais buscava - trazer a visão de segurança daquele ambiente - parecia impossível de botar em prática.

Quanto mais tempo passa, mais as empresas de IA parecem querer promover uma aceleração entre o que você digita e o que você recebe, como se a construção da tecnologia que vai suportar o mundo precisasse mesmo ser gerada na velocidade de um pensamento. Eles sabem que a maioria dessas tecnologias vão se tornar nada. Esquecidas em repositórios mortos, deletadas para sempre. Humanos têm decisões ruins, muitas decisões ruins, e essas decisões ruins moldam a percepção do que é uma decisão boa. O que depois ia se tornar o _Redemoinho_, ainda cheio de erros de decisão, só pôde ter existido porque me propus a colocar ideias pouco coesas em ambientes para teste. Hoje o _Redemoinho_ é muito mais próximo do que eu queria inicialmente: ter controle da minha tecnologia, e poder mensurar a segurança dela.

Ironicamente, por ser um programador, sinto que se eu tivesse me exposto a esse fluxo de tentativa e erro programando diretamente o código, depois desses quase 4 meses talvez eu estaria na mesma quantidade de código desenvolvido. A diferença é que pré-IA, a "onda de dopamina" não era igual, mas a frustração parecia menor. A IA pode aumentar a produtividade, mas aumenta muito sua incapacidade de foco, como se pudéssemos perder mais capacidade de foco como sociedade.

Nesse momento, só deixo de usar IA se inventarmos uma tecnologia que faça pelo menos o que ela faz. Impossível pensar qualquer futuro de tecnologia onde IA não tenha os dedos dela emaranhados no meio do todo, e não utilizá-la é se atrasar tecnologicamente perante quem define o nosso futuro tecnológico. Mas o uso dela é traiçoeiro. O que percebi nesse processo todo é que não interessa o quanto eu achasse saber o que eu queria: o que importa são as decisões de como chegar nesse objetivo. A IA vai tomar boa parte dessas decisões, cabe a nós sabermos quais decisões não abrimos mão de tomar e quão confiante estamos nas decisões que queremos que a IA tome.

Esse termômetro de decisão, o local onde começa a ficar muito crítico transferir a responsabilidade para IA, é nosso. É uma decisão nossa. Nós ainda somos responsáveis pelos códigos que provemos. Cabe a nós evitarmos essa cegueira.

Pensamento crítico não deixou de ser necessário com a existência da IA. Ele só parece ser alugável. 

