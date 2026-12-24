import type { Gest } from './gest';
import type { Who } from './sim';
/**
 * THE PLAYS. A beat = what the partner does, then the stage is yours; `on` = what your movement does to the story.
 * Steps, joined by «;» (show.ts runs them): in/out/lurk:X · say:X,key · act:X,name · w:seconds · wear:X,hat · hat:X (its hat flies off) · give:X,prop · take:X · prop:name[,x] · rm:prop · swap:a,b
 *   eat:X[,prop|hat] · toss:X (throws what it holds) · set:fall|bite|snow|dark|up · cry:key (children shout) · crowd:mood · fx:name,X · grow:X,k · nose:X,what · fly:X · land:X · glow:X · mitt · all:act
 *   X = M merchant, D doctor, G goat, C constable, X frozen imp, B bride, S snowman, H somebody's hand, P you.
 * `>beat` goes on, `>!end` is an ending, `>*` returns from an interlude, `>!near` crowns whoever stands next to you.
 * An answer is looked up as gesture → group (yes, no, fear, show) → any.
 */
export type Key = Gest | 'yes' | 'no' | 'fear' | 'show' | 'any';
export interface Beat { do: string; on: Partial<Record<Key, string>> }
export interface Play { id: string; set: 'square' | 'forest' | 'ward' | 'sky'; beats: Record<string, Beat>; ends: Record<string, string> }
export const GROUP: Record<Gest, Key | null> = { nod: 'yes', shake: 'no', faint: 'fear', hide: 'fear', jump: 'show', dance: 'show', whack: null, still: null };
export const answer = (b: Beat, g: Gest): string => b.on[g] ?? (GROUP[g] ? b.on[GROUP[g]!] : undefined) ?? b.on.any ?? '>*';

const FIR: Play = {
  id: 'fir', set: 'square', ends: { two: 'X,fir', bald: 'M,bald', quiet: 'X,pillow', dance: 'M,ball', best: 'P,fir', talk: 'M,fir', ran: 'M,boot', horn: 'G,star', arrest: 'C,fir', fall: 'C,papakha', laugh: 'C,bublik' },
  beats: {
    start: { do: 'prop:fir,360; w:.3; in:M; act:M,strut; say:M,brag', on: {
      nod: 'act:M,bow; hat:M; say:M,same; >guard', shake: 'act:M,swell; say:M,funny; act:M,shake; >guard', whack: 'hat:M; act:M,spin; say:M,help; >cop',
      fear: 'act:M,search; say:M,water; act:M,fan; set:snow; >guard', show: 'act:M,dance; say:M,oops; >guard', still: 'act:M,look; act:M,tremble; say:M,what; >guard' } },
    guard: { do: 'say:M,watch; act:M,nod; out:M; w:.3; lurk:X; cry:behind', on: {
      whack: 'act:X,faint; say:X,cold; >pity', hide: 'give:X,fir; act:X,sneak; cry:there; out:X; >gone', nod: 'say:X,shh; give:X,fir; act:X,nod; out:X; >gone',
      shake: 'act:X,shake; fx:needles,fir; swap:fir,bald; say:X,oi; out:X; >bald', faint: 'act:X,jump; say:X,alive; act:X,fan; >pity', show: 'give:X,fir; act:X,dance; cry:there; out:X; >gone',
      still: 'rm:fir; wear:P,fir; act:X,laugh; say:X,hihi; out:X; >disguise' } },
    gone: { do: 'in:M; act:M,search; say:M,where', on: {
      nod: 'act:M,swell; say:M,police; >cop', shake: 'act:M,shake; say:M,who; >goat', hide: 'act:M,search; say:M,youtoo; >goat', faint: 'act:M,faint; crowd:laugh; >cop',
      show: 'rm:fir; wear:P,fir; act:M,jump; >disguise', whack: 'hat:M; say:M,help; >cop', still: 'act:M,look; act:M,still; cry:imp; act:M,search; >goat' } },
    bald: { do: 'in:M; act:M,jump; say:M,bald', on: {
      nod: 'say:M,fashion; act:M,strut; >!bald', show: 'act:M,dance; >!dance', whack: 'hat:M; say:M,help; >cop', shake: 'hat:M; act:M,laugh; say:M,likeme; >!bald', any: 'act:M,cry; say:M,police; >cop' } },
    pity: { do: 'in:X; act:X,tremble; say:X,twig', on: {
      nod: 'give:X,fir; act:X,jump; fx:hearts,X; say:X,friend; >!two', faint: 'act:X,hug; fx:hearts,X; say:X,warm; >!two', hide: 'say:X,zzz; act:X,sleep; crowd:hush; >!quiet',
      show: 'act:X,dance; in:M; act:M,dance; >!dance', whack: 'act:X,sneeze; set:snow; in:M; say:M,where; >cop', shake: 'act:X,laugh; say:X,warm; fx:hearts,X; >!two', still: 'act:X,look; act:X,cry; crowd:aww; give:X,fir; >!two' } },
    disguise: { do: 'in:M; act:M,jump; say:M,found; wear:P,ball', on: {
      nod: 'say:M,polite; act:M,bow; hat:M; >!best', still: 'act:M,bow; say:M,beauty; wear:P,star; >!best', shake: 'fx:needles,P; act:M,tremble; say:M,police; >cop', whack: 'say:M,talks; act:M,jump; out:M; crowd:laugh; >!talk',
      jump: 'say:M,grows; act:M,faint; >!best', dance: 'say:M,talks; act:M,dance; >!dance', hide: 'say:M,ran; act:M,cry; >!ran', faint: 'say:M,timber; act:M,faint; >!ran' } },
    goat: { do: 'in:G; act:G,chew; say:M,mouth', on: {
      whack: 'act:G,burp; prop:star; say:G,me; act:M,jump; >!horn', nod: 'act:G,nod; wear:G,ball; act:M,look; say:M,horns; >!horn', shake: 'act:G,shake; eat:G,hat; say:M,hat; >cop', show: 'act:G,dance; act:M,dance; >!dance', any: 'set:bite; act:G,eat; say:M,help; >cop' } },
    cop: { do: 'in:C; act:C,swell; say:C,hands', on: {
      nod: 'say:C,honest; act:C,cry; fx:hearts,C; give:C,fir; >!arrest', whack: 'rm:cap; wear:P,cap; act:C,jump; say:C,yessir; act:C,nod; >newcop', hide: 'act:C,search; say:C,guilty; act:C,sneak; >!arrest', faint: 'act:C,faint; w:.4; all:faint; crowd:laugh; >!fall',
      show: 'act:C,dance; all:dance; >!dance', shake: 'act:C,laugh; all:laugh; say:C,serve; >!laugh', still: 'act:C,still; w:.8; say:C,whome; act:C,laugh; >!laugh' } },
    newcop: { do: 'act:C,bow; say:C,orders', on: {
      nod: 'act:C,nod; say:C,arrested; give:C,fir; >!arrest', whack: 'act:C,faint; all:faint; >!fall', faint: 'act:C,faint; all:faint; >!fall', shake: 'all:shake; all:laugh; >!laugh', show: 'all:dance; >!dance', any: 'say:C,genius; act:C,swell; >!arrest' } },
  },
};
const DED: Play = {
  id: 'ded', set: 'forest', ends: { dM: 'M,beard', dG: 'G,beard', dX: 'X,beard', self: 'P,beard', real: 'H,gift', heap: 'M,dedhat', round: 'G,dedhat' },
  beats: {
    start: { do: 'in:M; wear:M,dedhat; wear:M,beard; act:M,strut; say:M,hoho; say:M,pay', on: {
      whack: 'hat:M; hat:M; act:M,look; say:M,wind; >two', nod: 'prop:bublik; act:M,eat; rm:bublik; say:M,tasty; >two', shake: 'say:M,real; act:M,shake; hat:M; act:M,look; say:M,wind; >two', hide: 'act:M,search; say:M,youtoo; >two',
      faint: 'say:M,glory; act:M,bow; hat:M; >two', show: 'say:M,poem; act:M,dance; >two', still: 'act:M,look; act:M,tremble; say:M,okay; hat:M; hat:M; >two' } },
    two: { do: 'in:G; wear:G,beard; say:G,meh; act:M,jump; say:M,fake', on: {
      whack: 'hat:G; eat:G,beard; act:M,laugh; >three', nod: 'act:G,bow; prop:boot; say:G,gift; >three', shake: 'act:G,shake; say:M,goat; act:G,burp; >three', fear: 'act:G,search; act:M,search; say:G,youtoo2; >three',
      show: 'act:G,dance; say:M,icandance; act:M,dance; >three', still: 'act:G,chew; act:G,look; crowd:laugh; >three' } },
    three: { do: 'set:snow; in:X; wear:X,dedhat; wear:X,beard; say:X,hoho2; cry:real', on: {
      whack: 'hat:X; act:X,sneeze; set:snow; >judge', nod: 'act:X,cry; fx:hearts,X; say:X,first; >judge', shake: 'act:X,tremble; act:M,laugh; act:G,laugh; >judge', fear: 'act:X,jump; say:X,dontfear; >judge',
      show: 'act:X,dance; say:X,warm; >judge', still: 'act:X,look; act:X,tremble; say:X,me3; >judge' } },
    judge: { do: 'all:swell; say:M,which; cry:choose', on: {
      nod: '>!near', whack: 'all:spin; hat:G; hat:X; rm:beard; wear:P,beard; wear:P,dedhat; say:M,grandpa; >!self', hide: 'set:dark; mitt; crowd:gasp; set:light; >!real', still: 'act:M,cry; act:X,cry; set:snow; mitt; >!real',
      shake: 'all:shake; w:.3; all:whack; all:faint; >!heap', faint: 'all:fan; all:faint; >!heap', show: 'all:dance; >!round' } },
  },
};
const DOC: Play = {
  id: 'doc', set: 'ward', ends: { spa: 'S,tea', average: 'D,therm', ward: 'D,pillow', gym: 'S,sausage', drsnow: 'S,tophat', nose: 'S,bublik', carrot: 'G,carrot', giant: 'S,bucket', flurry: 'D,snowball' },
  beats: {
    start: { do: 'in:S; act:S,sneeze; say:S,achoo; in:D; act:D,listen; say:D,ill', on: {
      nod: 'give:D,tea; say:D,hottea; act:S,gulp; grow:S,.74; >melt', shake: 'say:D,laughill; act:D,shake; >thermo', whack: 'hat:S; act:S,spin; say:D,opened; >nose', hide: 'act:D,search; say:D,nopulse; >pulse', faint: 'act:D,jump; say:D,epidemic; >thermo',
      show: 'say:D,gym; act:S,dance; act:D,dance; >pulse', still: 'act:D,listen; say:D,nopulse; >pulse' } },
    melt: { do: 'act:S,look; say:S,slim; act:D,swell; say:D,works', on: {
      nod: 'act:S,gulp; grow:S,.5; say:S,spa; act:D,bow; >!spa', show: 'set:snow; grow:S,1.32; say:S,big; >giant', shake: 'act:S,laugh; grow:S,1; say:S,better; >nose', whack: 'hat:D; act:D,spin; say:D,medoc; act:S,laugh; >pulse', fear: 'set:snow; grow:S,1.32; act:S,swell; >giant', still: 'say:S,tan; act:S,sleep; >!spa' } },
    thermo: { do: 'give:D,therm; act:D,jump; say:D,forty; act:S,tremble; say:S,minus', on: {
      nod: 'say:D,average; act:D,bow; >!average', whack: 'take:D; act:D,gulp; say:D,tasty2; >pulse', shake: 'all:laugh; say:D,average; >!average', faint: 'act:S,faint; all:faint; >!ward', show: 'say:D,cured; all:dance; >!gym', any: 'act:D,search; say:D,nopulse; >pulse' } },
    pulse: { do: 'act:D,listen; act:D,tremble; say:D,mypulse', on: {
      nod: 'act:D,faint; say:S,nurse; hat:D; rm:tophat; wear:S,tophat; give:S,tea; >!drsnow', whack: 'act:D,jump; say:D,alive2; fx:hearts,D; >nose', faint: 'all:faint; say:S,bedtime; >!ward', show: 'say:D,cured; all:dance; >!gym', shake: 'act:D,laugh; say:D,heard; >nose', any: 'act:S,listen; say:S,ticks; act:D,jump; >nose' } },
    nose: { do: 'in:G; act:G,eat; nose:S,off; say:S,mynose; act:D,search', on: {
      nod: 'nose:S,held; act:S,swell; say:S,handsome; >!nose', whack: 'act:G,burp; nose:S,carrot; say:G,pardon; >!carrot', show: 'nose:S,bublik; say:S,handsome; all:dance; >!gym', shake: 'act:G,laugh; nose:S,held; say:S,handsome; >!nose',
      fear: 'say:D,takemine; act:D,cry; nose:S,held; hat:D; wear:S,tophat; >!drsnow', still: 'act:G,look; act:G,cry; nose:S,carrot; crowd:aww; >!carrot' } },
    giant: { do: 'act:S,swell; set:fall; say:D,overdose', on: {
      whack: 'fx:snow,S; act:S,sneeze; grow:S,.7; set:snow; say:S,pheww; >!flurry', shake: 'fx:snow,S; act:S,sneeze; set:snow; all:sneeze; >!flurry', show: 'all:dance; >!gym', fear: 'act:S,faint; all:faint; >!ward', any: 'act:S,bow; act:D,faint; say:S,bigger; >!giant' } },
  },
};
const STAR: Play = {
  id: 'star', set: 'sky', ends: { glow: 'G,ball', sky: 'G,star', famous: 'G,tophat', ateall: 'G,pan', wed: 'B,ball', goatwed: 'G,veil', away: 'B,stick' },
  beats: {
    start: { do: 'in:G; act:G,look; say:G,dream; act:G,strut', on: {
      nod: 'act:G,jump; fx:hearts,G; say:G,really; >toss', shake: 'act:G,cry; crowd:aww; say:G,hungry; >eat', whack: 'fly:G; cry:where; >up', hide: 'act:G,search; say:G,alone; >eat', faint: 'say:G,fame; act:G,swell; >toss', show: 'say:G,teach; act:G,dance; >toss', still: 'act:G,look; act:G,chew; say:G,hungry; >eat' } },
    toss: { do: 'say:G,throw; act:G,tremble; cry:jump', on: {
      jump: 'fly:G; cry:where; >up', nod: 'act:G,nod; say:G,count; fly:G; cry:where; >up', dance: 'act:G,dance; act:G,spin; fly:G; cry:where; >up', whack: 'fly:G; cry:where; >up', shake: 'act:G,shake; say:G,scared; >bride', fear: 'act:G,jump; act:G,faint; set:fall; >eat', still: 'say:G,scared; act:G,sneak; >bride' } },
    up: { do: 'w:.7; land:G; wear:G,star; act:G,swell; say:G,gotit', on: {
      nod: 'act:G,bow; say:G,wife; >bride', whack: 'hat:G; rm:star; act:G,gulp; glow:G; say:G,ate; >!glow', shake: 'act:G,shake; hat:G; say:G,wife; >bride', faint: 'act:G,faint; set:up; >!sky', show: 'act:G,dance; >!famous', hide: 'act:G,search; say:G,alone; >bride', still: 'set:up; act:G,look; say:G,shine; >!sky' } },
    eat: { do: 'act:G,eat; set:bite; act:G,chew; say:G,tasty3', on: {
      nod: 'act:G,eat; set:bite; set:bite; say:G,salt; >!ateall', whack: 'act:G,burp; prop:boot; say:G,pardon; >bride', shake: 'act:G,shake; say:G,wife; >bride', show: 'act:G,dance; act:G,bow; >!famous', faint: 'act:G,tremble; set:fall; act:G,eat; >!ateall', any: 'act:G,eat; set:bite; >bride' } },
    bride: { do: 'in:B; act:B,strut; say:B,groom', on: {
      nod: 'say:B,you; act:B,hug; fx:hearts,B; act:G,laugh; >!wed', shake: 'act:B,swell; say:B,no; act:B,whack; >!away', hide: 'act:B,search; say:B,this; act:G,jump; wear:G,veil; >!goatwed', faint: 'say:B,light; act:B,hug; fx:hearts,B; >!wed', whack: 'say:B,strong; act:B,whack; set:fall; >!away', show: 'act:B,dance; act:G,dance; >!famous', still: 'act:B,look; act:B,tremble; say:B,shy; fx:hearts,B; >!wed' } },
  },
};
export const PLAYS: readonly Play[] = [FIR, DED, DOC, STAR];
export const GALA_ENDS: Record<string, string> = { hits: 'P,stick', faints: 'P,pillow', dances: 'P,ball', quiet: 'P,star' };
export const ALL_ENDS: readonly [string, string][] = [...PLAYS.flatMap((p) => Object.keys(p.ends).map((e): [string, string] => [p.id, e])), ...Object.keys(GALA_ENDS).map((e): [string, string] => ['gala', e])];

/** Mishaps between two beats. One answer, then the play goes on as if nothing had happened. */
/** before every play: the children call, you come out as you like */
export const PROLOGUE: Beat = { do: 'w:.3; cry:hello', on: { hide: 'crowd:laugh; cry:hello; >*', still: 'crowd:hush; >*', any: 'crowd:laugh; w:.4; >*' } };
export const INTER: Record<string, Beat> = {
  hand: { do: 'in:H; act:H,search; cry:hand', on: { nod: 'act:H,nod; crowd:laugh; out:H; >*', shake: 'act:H,shake; crowd:laugh; out:H; >*', whack: 'act:H,tremble; prop:tea; out:H; >*', fear: 'act:H,search; act:H,hug; out:H; >*', show: 'act:H,dance; out:H; >*', still: 'act:H,look; act:H,sneak; out:H; >*' } },
  fall: { do: 'set:fall; crowd:gasp', on: { nod: 'crowd:clap; set:up; >*', whack: 'set:up; cry:master; >*', faint: 'crowd:laugh; set:up; >*', any: 'crowd:laugh; set:up; >*' } },
  baby: { do: 'crowd:baby; cry:baby', on: { hide: 'crowd:peek; >*', faint: 'crowd:peek; >*', whack: 'crowd:baby; w:.5; crowd:peek; >*', any: 'w:.3; crowd:peek; >*' } },
  dark: { do: 'set:dark; crowd:gasp; cry:dark', on: { whack: 'set:light; crowd:clap; >*', still: 'w:.5; set:light; crowd:laugh; >*', any: 'crowd:laugh; set:light; >*' } },
  snow: { do: 'set:snow; w:.3; set:snow; cry:snow', on: { any: 'set:snow; crowd:laugh; >*' } },
  dog: { do: 'dog; cry:dog', on: { any: 'crowd:laugh; >*' } },
};
/** how everybody answers when there is no plot (free stage, gala) */
export const IMPROV: Record<Exclude<Who, 'P' | 'H'>, Record<Gest, string>> = {
  M: { nod: 'act:M,bow; hat:M', shake: 'act:M,swell; say:M,funny', faint: 'act:M,search; say:M,water', hide: 'act:M,search; say:M,youtoo', jump: 'act:M,jump; act:M,faint', dance: 'act:M,dance', whack: 'hat:M; act:M,spin; say:M,help', still: 'act:M,look; act:M,tremble; say:M,what' },
  D: { nod: 'act:D,nod; act:D,listen', shake: 'say:D,laughill; act:D,laugh', faint: 'say:D,epidemic; act:D,faint', hide: 'act:D,search; say:D,nopulse', jump: 'act:D,jump; say:D,cured', dance: 'say:D,gym; act:D,dance', whack: 'hat:D; act:D,faint', still: 'act:D,listen; say:D,nopulse' },
  G: { nod: 'act:G,nod; act:G,chew', shake: 'act:G,laugh; act:G,burp', faint: 'eat:G,held; act:G,chew', hide: 'act:G,eat; set:bite', jump: 'fly:G; land:G; act:G,faint', dance: 'act:G,dance', whack: 'eat:G,held; act:G,burp; say:G,pardon', still: 'act:G,look; act:G,chew' },
  C: { nod: 'act:C,nod; say:C,yessir', shake: 'act:C,laugh; say:C,serve', faint: 'act:C,faint', hide: 'act:C,search; say:C,hands', jump: 'act:C,jump; act:C,swell', dance: 'act:C,dance; act:C,still', whack: 'hat:C; act:C,spin; say:C,arrested', still: 'act:C,still; say:C,whome' },
  X: { nod: 'act:X,jump; say:X,friend', shake: 'act:X,shake; act:X,laugh', faint: 'act:X,fan; say:X,alive', hide: 'act:X,sneak; act:X,jump', jump: 'act:X,jump; act:X,spin', dance: 'act:X,dance; say:X,warm', whack: 'act:X,faint; say:X,cold', still: 'act:X,tremble; act:X,sneeze' },
  B: { nod: 'say:B,you; act:B,hug; fx:hearts,B', shake: 'act:B,swell; act:B,whack', faint: 'act:B,hug; say:B,light', hide: 'act:B,search; act:B,strut', jump: 'act:B,jump; act:B,laugh', dance: 'act:B,dance', whack: 'say:B,strong; act:B,whack', still: 'act:B,look; say:B,shy' },
  S: { nod: 'act:S,bow; hat:S', shake: 'act:S,laugh; fx:snow,S', faint: 'act:S,faint', hide: 'act:S,search', jump: 'act:S,jump; fx:snow,S', dance: 'act:S,dance', whack: 'hat:S; act:S,spin', still: 'act:S,look; act:S,sneeze' },
};
export const HELLO: Record<Exclude<Who, 'P' | 'H'>, string> = { M: 'in:M; act:M,strut; say:M,hi1', D: 'in:D; act:D,listen; say:D,hi2', G: 'in:G; act:G,chew; say:G,hi3', C: 'in:C; act:C,swell; say:C,hi4', X: 'in:X; act:X,sneak; say:X,hi5', B: 'in:B; act:B,strut; say:B,hi6', S: 'in:S; act:S,sneeze; say:S,hi7' };
export const GUESTS = Object.keys(HELLO) as Exclude<Who, 'P' | 'H'>[];
