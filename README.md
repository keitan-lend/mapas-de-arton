# Mapas de Arton (Foundry v14)

> [!IMPORTANT]
> **Projeto de fã, sem fins lucrativos e sem vínculo com a editora.**
> Tormenta 20 é propriedade da [Jambô Editora](https://jamboeditora.com.br/).
> Este módulo não substitui os livros.
>
> **Caso solicitado pela editora esse módulo será tirado do ar imediatamente!**

Cenas de Arton, seus reinos e outros mapas, com pins e diários.

## Instalação
No Foundry, em **Instalar módulo**, cole no campo "URL do manifesto":

    https://github.com/keitan-lend/mapas-de-arton/releases/latest/download/module.json

Depois ative o módulo no mundo e importe o mapa desejado pelo compêndio **Mapas de Arton**.

## Uso
Clique num pin para ver o texto em um popup; duplo clique abre o diário.

Para liberar os textos aos jogadores, ligue **Jogadores veem os textos dos mapas** nas configurações do módulo.

## Créditos
Dados dos locais e mapa interativo: [artonMap](https://github.com/YuriAlessandro/artonMap), de Yuri Alessandro, do [Fichas de Nimb](https://fichasdenimb.com.br/).

## Desenvolvimento (Node 20+)
    git clone --depth 1 https://github.com/YuriAlessandro/artonMap
    npm install
    npm run build

## Nova versão
    git tag v0.3.1
    git push origin v0.3.1
