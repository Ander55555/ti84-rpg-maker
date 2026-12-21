; =====================================================================
;  TI-84 RPG MAKER ENGINE (based on Blade of the Nine Oni)
;  A top-down action adventure engine for the TI-84 Plus / TI-84 Plus
;  Silver Edition (also TI-83 Plus).  No shell needed:  Asm(prgmNAME)
;
;  This program is the engine. Each stage lives in its own AppVar,
;  <prefix>ST1, ST2 ... (they may sit in Archive). The game keeps its save
;  in <prefix>SAVE and borrows a work AppVar, <prefix>TMP, while it runs.
;  Art and text are in <prefix>DATA, copied in behind the program.
;
;  config.inc (made by the RPG maker for each game) sets the game's
;  numbers and picks the combat module: combat_realtime.asm or
;  combat_turn.asm, or a maker's own.
;
;  Assembler: pasmo (raw binary), packaged to .8xp by the RPG maker
; =====================================================================

            include "config.inc"

GBUF        equ $9340           ; plotSScreen, 768 bytes, our draw buffer
VARS        equ $9872           ; appBackUpScreen, 768 bytes free RAM
OP1         equ $8478

; ---- OS entry points (bcall = rst 28h + address)
_ClrLCDFull equ $4540
_GrBufClr   equ $4BD0
_HomeUp     equ $4558
_ChkFindSym equ $42F1
_CreateAppVar equ $4E6A
_DelVarArc  equ $4FC6
_MemChk     equ $42E5
_InsertMem  equ $42F7
_PutS       equ $450A
_NewLine    equ $452E
asm_prgm_size equ $89EC         ; how much RAM Asm( gave this program

; Asm( runs at most 8 KB. The first SPLIT bytes go in the program; the
; rest (art and text) is the AppVar ONIDATA, copied in behind it at start.
SPLIT       equ 8100
DATA_AT     equ $9D95+SPLIT

; ---- key bits returned by read_keys
K_DOWN      equ 0
K_LEFT      equ 1
K_RIGHT     equ 2
K_UP        equ 3
K_2ND       equ 4
K_ALPHA     equ 5
K_MODE      equ 6
K_CLEAR     equ 7

; ---- tile flags (one byte per tile, from the stage file)
TF_SOLID    equ 1
TF_CUT      equ 2
TF_SLOW     equ 4               ; mud
TF_ICE      equ 8               ; SLOW + ICE together = conveyor (dir = tile & 3)
TF_HURT     equ 16              ; pit / lava
TF_DOOR     equ 32
TF_SHRINE   equ 64
TF_SWITCH   equ 128
; tiles 11/12 swap on the stage's beat, 13/14 swap when a switch is hit,
; 15 is what lies off the screen (always solid)

; ---- entity types (1-4: the stage's own enemy kinds)
E_BOSS      equ 5
E_PUFF      equ 6
E_HEART     equ 7
E_GEM       equ 8
E_KEY       equ 9
E_VESSEL    equ 10
E_BELL      equ 11
E_SHURI     equ 12
E_SHOT      equ 13
E_BOULDER   equ 14
E_STASH     equ 15
E_NPC       equ 16              ; stage file: 16 + talker number

; enemy behaviours and flags (stage file, 4 bytes per kind)
EF_ARMOR    equ 1               ; front is armored
EF_FLY      equ 2               ; floats over pits and lava
EF_SHOOT    equ 4               ; walkers sometimes shoot
; boss flags
BF_STUN     equ 1               ; only hurt while stunned
BF_TRAIL    equ 2               ; charges leave flames
BF_FLY      equ 4

NENTS       equ 10
ES          equ 10              ; bytes per entity
MAXSTAGE    equ 3072            ; biggest stage file
SH_SIZE     equ 68              ; stage header
NPTRS       equ 14
GS_SIZE     equ 40

; ---- RAM layout
room        equ VARS            ; 84 bytes, current room tiles 12x7
ents        equ VARS+84         ; NENTS * ES bytes
                                ; +0 type +1 x +2 y +3 dir +4 timer
                                ; +5 hp +6 hurt +7 knock dir / dy
                                ; +8 state +9 aux
stg         equ VARS+184        ; stage header (pointers made absolute)
stg_num     equ stg+1
stg_w       equ stg+2
stg_h       equ stg+3
stg_n       equ stg+4
stg_sroom   equ stg+5
stg_sx      equ stg+6
stg_sy      equ stg+7
stg_broom   equ stg+8
stg_shut    equ stg+9
stg_pulse   equ stg+10
stg_bhp     equ stg+11
stg_bph2    equ stg+12
stg_bph3    equ stg+13
stg_bflags  equ stg+14
stg_bsum    equ stg+15
stg_bspd    equ stg+16
stg_mx      equ stg+17
stg_my      equ stg+18
stg_msx     equ stg+19
stg_msy     equ stg+20
stg_mbw     equ stg+21
stg_mbh     equ stg+22
stg_edef    equ stg+24
stg_rooms   equ stg+40
stg_ents    equ stg+42
stg_tgfx    equ stg+44
stg_tflags  equ stg+46
stg_egfx    equ stg+48
stg_bgfx    equ stg+50
stg_scr     equ stg+52          ; 3 boss scripts, one per phase
stg_tname   equ stg+58
stg_tintro  equ stg+60
stg_tboss   equ stg+62
stg_tclear  equ stg+64
stg_talk    equ stg+66          ; talking characters and signs

gs          equ stg+SH_SIZE     ; saved game state, GS_SIZE bytes
gs_valid    equ gs+0
gs_stage    equ gs+1            ; 1..9, 10 = all done
gs_bells    equ gs+2
gs_maxhp    equ gs+3
gs_gems     equ gs+4            ; 2 bytes
gs_swlv     equ gs+6
gs_shlv     equ gs+7
gs_ms       equ gs+8            ; next gem milestone
gs_cproom   equ gs+9            ; checkpoint ($FF = start of stage)
gs_cpx      equ gs+10
gs_cpy      equ gs+11
gs_keys     equ gs+12
gs_boss     equ gs+13
gs_switch   equ gs+14
gs_keybits  equ gs+15           ; 4 bytes each: one bit per room
gs_doorbits equ gs+19
gs_vesbits  equ gs+23
gs_litbits  equ gs+27
gs_visbits  equ gs+31
gs_rvalid   equ gs+35           ; 1: continue where Jenkin was on quitting
gs_rroom    equ gs+36
gs_rx       equ gs+37
gs_ry       equ gs+38
gs_rhp      equ gs+39
GS_STAGE    equ gs+9
GS_STAGE_N  equ 26

rt          equ gs+GS_SIZE
px          equ rt+0
py          equ rt+1
pdir        equ rt+2
php         equ rt+3
pinv        equ rt+4
patk        equ rt+5
pknock      equ rt+6
pkdir       equ rt+7
pwalk       equ rt+8
roomx       equ rt+9
roomy       equ rt+10
roomidx     equ rt+11
keys        equ rt+12
keysprev    equ rt+13
newkeys     equ rt+14
keys2       equ rt+15           ; bit 0 GRAPH (map), bit 1 ENTER (pause)
keys2prev   equ rt+16
newkeys2    equ rt+17
frame       equ rt+18
rng         equ rt+19           ; 2
f_seal      equ rt+21
f_shut      equ rt+22
boxa        equ rt+23           ; x,y,w,h
boxb        equ rt+27
ps_ptr      equ rt+31           ; 2
ps_rows     equ rt+33
ps_nr       equ rt+34
ps_shift    equ rt+35
savesp      equ rt+36           ; 2
ds_x0       equ rt+38
bf_tab      equ rt+39           ; 2
bf_base     equ rt+41           ; 2 (y, x)
hit_dir     equ rt+43
on_shrine   equ rt+44
dummytile   equ rt+45
tmp1        equ rt+46
tmp2        equ rt+47
in_game     equ rt+48
mp_x        equ rt+49
mp_y        equ rt+50
mp_i        equ rt+51
sbase       equ rt+52           ; 2: stage data (in ONITMP)
savep       equ rt+54           ; 2: ONISAVE data
smask       equ rt+56           ; which tile flags block the mover
entry_x     equ rt+57
entry_y     equ rt+58
rprops      equ rt+59
pslide      equ rt+60           ; ice: 0, or dir+1
sw_cool     equ rt+61
hitdmg      equ rt+62
pulse_st    equ rt+63
b_ip        equ rt+64           ; boss script position
b_pat       equ rt+65
b_cnt       equ rt+66
b_tim       equ rt+67
b_stun      equ rt+68
b_hide      equ rt+69
b_phase     equ rt+70
b_sub       equ rt+71
dark        equ rt+72
fl_page     equ rt+73
fl_save     equ rt+74
cur_beh     equ rt+75
cur_spd     equ rt+76
cur_flg     equ rt+77
remap       equ rt+78           ; 16: tile drawing remap
scratch     equ rt+94           ; 16
dk_c0       equ rt+110
dk_c1       equ rt+111
dk_r0       equ rt+112
dk_r1       equ rt+113
tmpw        equ rt+114          ; 2
osmsg       equ rt+116          ; 2: message to leave on the home screen

            org $9D93
            db $BB,$6D          ; AsmPrgm token

start:
            di
            ld hl,VARS
            ld de,VARS+1
            ld bc,767
            ld (hl),0
            ldir
            ld (savesp),sp
            xor a
            out ($20),a         ; CPU at 6 MHz (SE / 84+); timing assumes it
            ld a,$01            ; LCD: 8-bit mode
            call lcd_cmd
            ld a,$05            ; LCD: auto-increment rows (X)
            call lcd_cmd
            ld a,r
            or 1
            ld l,a
            ld h,$5A
            ld (rng),hl
            call load_data
            call init_files
            ld hl,(savep)
            ld de,gs
            ld bc,GS_SIZE
            ldir

; ===================================================================== title
title:
            xor a
            ld (in_game),a
            call clr_gbuf
            ld hl,title_logo        ; big "BLADE" logo, 12 rows
            ld de,GBUF+12*3
            ld bc,12*12
            ldir
            call draw_border
            ld hl,txt_title2
            ld de,$1210             ; x=18 y=16
            call draw_str
            ld hl,player_0
            ld a,16
            ld e,24
            call putspr
            ld hl,bell
            ld a,74
            ld e,24
            call putspr
            ld hl,txt_bells
            ld de,$1F1A             ; x=31 y=26
            call draw_str
            ld a,(gs_bells)
            ld de,$3B1A             ; x=59
            call draw_num1
            ld hl,txt_gems
            ld de,$1F21             ; x=31 y=33
            call draw_str
            ld hl,(gs_gems)
            ld de,$3721             ; x=55
            call draw_num3
            ld hl,txt_title3
            ld de,$062A             ; x=6 y=42
            call draw_str
            ld hl,txt_title4
            ld de,$0631
            call draw_str
            ld hl,txt_title5
            ld de,$0638
            call draw_str
            call lcd_copy
            call read_keys
title_wait:
            call read_keys
            call frame_delay
            call rand               ; stir the random generator
            ld a,(newkeys)
            bit K_2ND,a
            jr nz,title_play
            bit K_MODE,a
            jr nz,title_new
            jr title_wait
title_play:
            ld a,(gs_valid)
            or a
            jr z,title_new
            ld a,(gs_stage)
            cp NSTAGES+1
            jr c,tp_go
            ld hl,txt_done
            call msg_screen
            jp title
tp_go:      ld a,(gs_cproom)
            cp $FF
            jp z,begin_stage
            call load_stage
            ld a,(gs_rvalid)
            or a
            jp z,resume
            xor a                   ; back to the exact spot of the quit
            ld (gs_rvalid),a
            call respawn
            ld a,(gs_rroom)
            call rs_room            ; roomx, roomy from that room
            ld a,(gs_rx)
            ld (px),a
            ld a,(gs_ry)
            ld (py),a
            ld a,(gs_rhp)
            ld (php),a
            jp game_start
title_new:
            ld hl,gs
            ld b,GS_SIZE
            xor a
tn_clr:     ld (hl),a
            inc hl
            djnz tn_clr
            inc a
            ld (gs_stage),a
            ld a,START_HP
            ld (gs_maxhp),a
            ld hl,txt_intro1
            call msg_screen
            ld hl,txt_intro2
            call msg_screen
            ld hl,txt_intro3
            call msg_screen
            ; fall through

; start the stage in gs_stage from its beginning
begin_stage:
            call load_stage
            ld hl,GS_STAGE
            ld b,GS_STAGE_N
            xor a
bs_clr:     ld (hl),a
            inc hl
            djnz bs_clr
            ld a,(stg_sroom)
            ld (gs_cproom),a
            ld a,(stg_sx)
            ld (gs_cpx),a
            ld a,(stg_sy)
            ld (gs_cpy),a
            ld hl,(stg_tintro)
            call msg_screen
            call save_game
resume:
            call respawn
game_start:
            ld a,1
            ld (in_game),a
            call load_room
            ld a,1
            ld (on_shrine),a

; ===================================================================== main loop
main_loop:
            call read_keys
            ld a,(newkeys)
            bit K_MODE,a
            call nz,status_screen
            ld a,(newkeys2)
            bit 0,a
            call nz,map_screen
            ld a,(newkeys2)
            bit 1,a
            call nz,pause_screen
            ld hl,frame
            inc (hl)
            ld a,(sw_cool)
            or a
            jr z,ml_1
            dec a
            ld (sw_cool),a
ml_1:       call pulse_tick
            call update_player
            call update_ents
            call check_shutter
            call check_shrine
            call render
            call frame_delay
            ld a,(f_seal)
            or a
            jp nz,stage_clear
            ld a,(php)
            or a
            jp z,game_over
            jr main_loop

; ---------------------------------------------------------------------
respawn:                            ; put Jenkin at the checkpoint
            ld a,(gs_maxhp)
            ld (php),a
            xor a
            ld (pinv),a
            ld (patk),a
            ld (pknock),a
            ld (pwalk),a
            ld (f_seal),a
            ld (pslide),a
            ld a,1
            ld (pdir),a
            ld a,(gs_cpx)
            ld (px),a
            ld a,(gs_cpy)
            ld (py),a
            ld a,(gs_cproom)
rs_room:    ld b,0                  ; room index a -> roomx, roomy
            ld hl,stg_w
rs_div:     cp (hl)
            jr c,rs_done
            sub (hl)
            inc b
            jr rs_div
rs_done:    ld (roomx),a
            ld a,b
            ld (roomy),a
            ret

game_over:
            ld hl,txt_over
            call msg_screen
            call respawn
            jp game_start

stage_clear:
            ld a,(gs_stage)
            ld (gs_bells),a
            ld hl,(stg_tclear)
            call msg_screen
            ld hl,gs_stage
            inc (hl)
            ld hl,GS_STAGE
            ld b,GS_STAGE_N
            xor a
sc_clr:     ld (hl),a
            inc hl
            djnz sc_clr
            dec a
            ld (gs_cproom),a        ; $FF: next stage starts from the top
            call save_game
            ld a,(gs_stage)
            cp NSTAGES+1
            jp c,begin_stage
            ld hl,txt_ending1
            call msg_screen
            ld hl,txt_ending2
            call msg_screen
            jp title

save_game:
            ld a,1
            ld (gs_valid),a
            ld hl,gs
            ld de,(savep)
            ld bc,GS_SIZE
            ldir
            ret

; ===================================================================== files
; Find or make ONISAVE, make the work AppVar ONITMP
init_files:
            ld hl,name_tmp          ; left over from a crash? remove it
            call find_var
            jr c,if_1
            rst $28
            dw _DelVarArc
if_1:       ld hl,name_save
            call find_var
            jr nc,if_have
            ld hl,GS_SIZE
            call create_var
            inc de
            inc de
            ld (savep),de
            ld h,d
            ld l,e
            ld b,GS_SIZE
if_z:       ld (hl),0
            inc hl
            djnz if_z
            jr if_tmp
if_have:    ld a,b
            or a
            ld hl,txt_unarc
            jp nz,fatal
            ex de,hl
            ld c,(hl)
            inc hl
            ld b,(hl)
            inc hl
            ld (savep),hl
            push hl
            ld hl,GS_SIZE-1
            or a
            sbc hl,bc
            pop hl
            jr c,if_tmp             ; full size: use it
            ld de,gs                ; an older, shorter save: copy it out,
            ldir                    ; make a new one and copy it back
            ld hl,name_save
            call find_var
            rst $28
            dw _DelVarArc
            ld hl,name_save
            call find_var
            ld hl,GS_SIZE
            call create_var
            inc de
            inc de
            ld (savep),de
            ld hl,gs
            ld bc,GS_SIZE
            ldir
if_tmp:     ld hl,name_tmp
            call find_var
            ld hl,MAXSTAGE
            call create_var
            inc de
            inc de
            ld (sbase),de
            ret

; hl = name (type byte + name + 0, 9 bytes) -> OP1, then look it up
find_var:
            ld de,OP1
            ld bc,9
            ldir
            rst $28
            dw _ChkFindSym
            ret

; hl = size, name in OP1. -> de = new variable (size word first)
create_var:
            push hl
            rst $28
            dw _MemChk
            pop de
            push de
            or a
            sbc hl,de
            jr c,cv_low
            ld de,200
            sbc hl,de
            jr c,cv_low
            pop hl
            rst $28
            dw _CreateAppVar
            ret
cv_low:     pop hl
            ld hl,txt_lowram
            ; fall into fatal

fatal:                              ; show a message, then leave
            call msg_screen
            jp quit

; copy the stage AppVar ONISTn (n = gs_stage) into ONITMP
load_stage:
            ld hl,name_stage
            ld de,OP1
            ld bc,9
            ldir
            ld a,(gs_stage)
            add a,'0'
            cp '9'+1
            jr c,ls_ch
            add a,'A'-'9'-1         ; stages 10 and up: A, B, C ...
ls_ch:      ld (OP1+STAGE_CH),a
            rst $28
            dw _ChkFindSym
            ld hl,txt_missing
            jp c,fatal
            ld a,b
            or a
            jr z,ls_ram
            ld (fl_page),a          ; archived: read it out of Flash
            ex de,hl
            ld de,scratch
            ld bc,10                ; flag, size, type, type2, ver, addr, page, len
            call fl_copy
            ld a,(scratch+9)        ; name length
            ld c,a
            ld b,0
            ld de,scratch
            call fl_copy            ; skip the name
            ld de,scratch
            ld bc,2
            call fl_copy            ; data size
            ld bc,(scratch)
            call ls_size
            ld de,(sbase)
            call fl_copy
            jr ls_reloc
ls_ram:     ex de,hl
            ld c,(hl)
            inc hl
            ld b,(hl)
            inc hl
            call ls_size
            ld de,(sbase)
            ldir
ls_reloc:   ld ix,(sbase)           ; make the header pointers absolute
            ld a,(ix+0)
            cp 'O'
            ld hl,txt_missing
            jp nz,fatal
            ld de,40
            add ix,de
            ld b,NPTRS
lr_rel:     ld l,(ix+0)
            ld h,(ix+1)
            ld de,(sbase)
            add hl,de
            ld (ix+0),l
            ld (ix+1),h
            inc ix
            inc ix
            djnz lr_rel
            ld hl,(sbase)
            ld de,stg
            ld bc,SH_SIZE
            ldir
            xor a
            ld (pulse_st),a
            ret
ls_size:    push hl                 ; bc = size: must fit in ONITMP
            ld hl,MAXSTAGE
            or a
            sbc hl,bc
            pop hl
            ret nc
            ld hl,txt_missing
            jp fatal

; copy bc bytes from Flash page (fl_page), address hl ($4000-$7FFF), to de
; hl and fl_page move along, crossing into the next page when needed
fl_copy:
            ld a,b
            or c
            ret z
            in a,($06)
            ld (fl_save),a
            ld a,(fl_page)
            out ($06),a
fc_loop:    ld a,(hl)
            ld (de),a
            inc de
            inc hl
            bit 7,h
            jr z,fc_ok
            ld h,$40
            ld a,(fl_page)
            inc a
            ld (fl_page),a
            out ($06),a
fc_ok:      dec bc
            ld a,b
            or c
            jr nz,fc_loop
            ld a,(fl_save)
            out ($06),a
            ret

; Grow this program's RAM and copy the AppVar ONIDATA in at DATA_AT.
; The OS frees it all on exit, since asm_prgm_size covers it.
load_data:
            ld hl,(asm_prgm_size)
            ld de,SPLIT
            or a
            sbc hl,de
            ld hl,os_bad
            jp c,ld_fail            ; not run with Asm( as expected
            rst $28
            dw _MemChk
            ld de,DATA_LEN+400
            or a
            sbc hl,de
            ld hl,os_lowram
            jr c,ld_fail
            ld hl,name_data         ; find it before growing anything
            call find_var
            ld hl,os_nodata
            jr c,ld_fail
            ld hl,(asm_prgm_size)   ; insert right after what Asm( made
            ld de,$9D95
            add hl,de
            ex de,hl
            ld hl,DATA_LEN
            rst $28
            dw _InsertMem
            ld hl,(asm_prgm_size)
            ld de,DATA_LEN
            add hl,de
            ld (asm_prgm_size),hl
            ld hl,name_data         ; look again: the insert moved it
            call find_var
            ld a,b
            or a
            jr z,ld_ram
            ld (fl_page),a          ; archived
            ex de,hl
            ld de,scratch
            ld bc,10
            call fl_copy
            ld a,(scratch+9)
            ld c,a
            ld b,0
            ld de,scratch
            call fl_copy
            ld de,scratch
            ld bc,2
            call fl_copy
            call ld_chk
            ld de,DATA_AT
            jp fl_copy
ld_ram:     ex de,hl
            ld e,(hl)
            inc hl
            ld d,(hl)
            inc hl
            ld (scratch),de
            call ld_chk
            ld de,DATA_AT
            ldir
            ret
ld_chk:     ld bc,(scratch)         ; size must match this program
            push hl
            ld hl,DATA_LEN
            or a
            sbc hl,bc
            pop hl
            ret z
            ld hl,os_nodata
ld_fail:    ld (osmsg),hl
            jp quit

load_data_end:
os_bad:     db "RUN WITH Asm(",0
os_lowram:  db "NEED MORE FREE RAM",0
            include "names.inc"     ; os_nodata, name_data, name_save,
                                    ; name_tmp, name_stage (9 bytes each)

; ---------------------------------------------------------------------
quit_save:                          ; CLEAR during play: save and quit
            xor a
            ld (gs_rvalid),a
            ld a,(stg_broom)        ; not in a shut boss arena: lantern then
            ld b,a
            ld a,(roomidx)
            cp b
            jr nz,qs_ok
            ld a,(f_shut)
            or a
            jr z,qs_ok
            ld a,(gs_boss)
            or a
            jr z,qs_sv
qs_ok:      ld a,1
            ld (gs_rvalid),a
            ld a,(roomidx)
            ld (gs_rroom),a
            ld a,(px)
            ld (gs_rx),a
            ld a,(py)
            ld (gs_ry),a
            ld a,(php)
            ld (gs_rhp),a
qs_sv:      call save_game
quit:
            ld sp,(savesp)
            ld a,$FF
            out ($01),a
            ld hl,name_tmp          ; give back the work AppVar
            call find_var
            jr c,q_1
            rst $28
            dw _DelVarArc
q_1:        im 1
            ei
            rst $28
            dw _GrBufClr
            rst $28
            dw _ClrLCDFull
            rst $28
            dw _HomeUp
            set 0,(iy+3)            ; graph screen needs redraw
            res 4,(iy+9)            ; clear ON-key break flag
            ld hl,(osmsg)
            ld a,h
            or l
            ret z
            rst $28
            dw _PutS
            rst $28
            dw _NewLine
            ret

; ===================================================================== bits
; hl = bit array, a = index -> hl = byte, a = mask
bit_ptr:
            push bc
            ld c,a
            rrca
            rrca
            rrca
            and $1F
            add a,l
            ld l,a
            adc a,h
            sub l
            ld h,a
            ld a,c
            and 7
            ld b,a
            ld a,1
            jr z,bp_d
bp_l:       add a,a
            djnz bp_l
bp_d:       pop bc
            ret
test_bit:   call bit_ptr            ; nz if set
            and (hl)
            ret
set_bit:    call bit_ptr
            or (hl)
            ld (hl),a
            ret

; a = tile -> a = its flags. keeps everything else
tflag:
            push hl
            push de
            ld hl,(stg_tflags)
            ld e,a
            ld d,0
            add hl,de
            ld a,(hl)
            pop de
            pop hl
            ret

; ===================================================================== player
update_player:
            call up_control
            ; the ground under Jenkin: pits, conveyors, wind
            ld a,(px)
            add a,4
            ld b,a
            ld a,(py)
            add a,4
            ld c,a
            call tile_at
            ld e,a
            call tflag
            bit 4,a
            jr nz,up_hurt
            and TF_SLOW+TF_ICE
            cp TF_SLOW+TF_ICE
            jr nz,up_wind
            ld a,e
            and 3
            call player_step        ; carried by the floor
up_wind:    ld a,(rprops)
            bit 5,a
            ret z
            ld a,(frame)
            and 127
            cp 48
            ret nc
            ld a,(frame)
            and 1
            ret nz
            ld a,(rprops)
            rlca
            rlca
            and 3
            jp player_step
up_hurt:    ld a,(entry_x)          ; fell in: back to where we came in
            ld (px),a
            ld a,(entry_y)
            ld (py),a
            xor a
            ld (pslide),a
            ld (pknock),a
            ld a,(pinv)
            or a
            ret nz
            ld a,PIT_DMG
            call hurt_player
            ld a,INV_TIME
            ld (pinv),a
            ret
; a = damage: take it from Jenkin's hearts (not below 0)
hurt_player:
            ld b,a
            ld a,(php)
            sub b
            jr nc,hp_ok
            xor a
hp_ok:      ld (php),a
            ret

up_control:
            ld a,(pinv)
            or a
            jr z,up_noinv
            dec a
            ld (pinv),a
up_noinv:
            ld a,(pknock)
            or a
            jr z,up_noknock
            dec a
            ld (pknock),a
            xor a
            ld (pslide),a
            ld a,(pkdir)
            call player_step
            ld a,(pkdir)
            jp player_step
up_noknock:
            ld a,(patk)
            or a
            jr z,up_noatk
            dec a
            ld (patk),a
            ret z
            call sword_tile
            call sword_hits
            jr up_slide
up_noatk:
            ld a,(newkeys)
            bit K_2ND,a
            jr z,up_noswing
            call try_talk
            ret c                   ; talked instead of swinging
            ld a,13
            ld (patk),a
            ret
up_noswing:
            bit K_ALPHA,a
            call nz,throw_shuriken
up_slide:   ld a,(pslide)           ; sliding on ice: no steering
            or a
            jr z,up_walk
            dec a
            push af
            call player_step
            pop bc
            jr c,up_stop
            ld a,b
            call player_step
            jr c,up_stop
            call under_flags
            and TF_SLOW+TF_ICE
            cp TF_ICE
            ret z
up_stop:    xor a
            ld (pslide),a
            ret
up_walk:
            ld a,(patk)
            or a
            ret nz
            ld a,(keys)
            ld c,1
            bit K_UP,a
            jr nz,up_go
            ld c,0
            bit K_DOWN,a
            jr nz,up_go
            ld c,2
            bit K_LEFT,a
            jr nz,up_go
            ld c,3
            bit K_RIGHT,a
            ret z
up_go:
            ld a,c
            ld (pdir),a
            ld hl,pwalk
            inc (hl)
            ; walking off an edge?
            or a
            jr nz,up_g1
            ld a,(py)               ; down
            cp 56
            jr z,room_down
            jr up_step
up_g1:      dec a
            jr nz,up_g2
            ld a,(py)               ; up
            cp 8
            jr z,room_up
            jr up_step
up_g2:      dec a
            jr nz,up_g3
            ld a,(px)               ; left
            or a
            jr z,room_left
            jr up_step
up_g3:      ld a,(px)               ; right
            cp 88
            jr z,room_right
up_step:
            call under_flags        ; mud: half speed
            and TF_SLOW+TF_ICE
            cp TF_SLOW
            jr nz,up_st2
            ld a,(frame)
            and 1
            ret nz
up_st2:     ld a,(pdir)
            call player_step
            jr c,up_blocked
            call under_flags        ; stepped onto ice: start sliding
            and TF_SLOW+TF_ICE
            cp TF_ICE
            ret nz
            ld a,(pdir)
            inc a
            ld (pslide),a
            ret
up_blocked:
            call try_door
            jp corner_assist

room_left:  ld hl,roomx
            dec (hl)
            ld a,88
            ld (px),a
            jp load_room
room_right: ld hl,roomx
            inc (hl)
            xor a
            ld (px),a
            jp load_room
room_up:    ld hl,roomy
            dec (hl)
            ld a,56
            ld (py),a
            jp load_room
room_down:  ld hl,roomy
            inc (hl)
            ld a,8
            ld (py),a
            jp load_room

; flags of the tile under Jenkin's middle -> a
under_flags:
            ld a,(px)
            add a,4
            ld b,a
            ld a,(py)
            add a,4
            ld c,a
            call tile_at
            jp tflag

; a = dir. moves the player 1 px if free. carry = blocked
player_step:
            push af
            ld a,TF_SOLID
            ld (smask),a
            pop af
            call dir_delta          ; d = dx, e = dy
            ld a,(px)
            add a,d
            ld b,a
            cp 89                   ; never past the screen edges
            ccf
            ret c
            ld a,(py)
            add a,e
            ld c,a
            cp 8
            ret c
            cp 57
            ccf
            ret c
            ld hl,offs_small
            call box_free
            ret c
            ld a,b
            ld (px),a
            ld a,c
            ld (py),a
            ret

; a = dir -> d = dx, e = dy
dir_delta:
            push hl
            add a,a
            ld hl,dir_tab
            add a,l
            ld l,a
            adc a,h
            sub l
            ld h,a
            ld d,(hl)
            inc hl
            ld e,(hl)
            pop hl
            ret
dir_tab:    db 0,1, 0,-1, -1,0, 1,0

; a = dir8 (0 E, 1 SE, 2 S ... 7 NE) -> d = dx, e = dy (-1..1)
dir8_vec:
            push hl
            and 7
            add a,a
            ld hl,dir8_tab
            add a,l
            ld l,a
            adc a,h
            sub l
            ld h,a
            ld d,(hl)
            inc hl
            ld e,(hl)
            pop hl
            ret
dir8_tab:   db 1,0, 1,1, 0,1, -1,1, -1,0, -1,-1, 0,-1, 1,-1
d4to8:      db 2,6,4,0

; when walking into a wall edge, slide around the corner (2 px slack)
corner_assist:
            ld a,(pdir)
            cp 2
            jr nc,ca_horiz
            call dir_delta
            ld a,(py)
            add a,e
            ld c,a
            ld a,(px)
            and 7
            cp 4
            ld a,(px)
            jr c,ca_v_left
            add a,2
            ld b,a
            ld hl,offs_small
            call box_free
            ret c
            ld hl,px
            inc (hl)
            ret
ca_v_left:  sub 2
            ld b,a
            ld hl,offs_small
            call box_free
            ret c
            ld hl,px
            dec (hl)
            ret
ca_horiz:
            call dir_delta
            ld a,(px)
            add a,d
            ld b,a
            ld a,(py)
            and 7
            cp 4
            ld a,(py)
            jr c,ca_h_up
            add a,2
            ld c,a
            ld hl,offs_small
            call box_free
            ret c
            ld hl,py
            inc (hl)
            ret
ca_h_up:    sub 2
            ld c,a
            ld hl,offs_small
            call box_free
            ret c
            ld hl,py
            dec (hl)
            ret

; open a stone gate if we hold a key and are pushing into it
try_door:
            ld a,(gs_keys)
            or a
            ret z
            ld a,(pdir)
            call dir_delta
            ld a,(px)
            add a,4
            add a,d
            add a,d
            add a,d
            add a,d
            ld b,a
            ld a,(py)
            add a,4
            add a,e
            add a,e
            add a,e
            add a,e
            ld c,a
            call tile_at
            call tflag
            and TF_DOOR
            ret z
            ld hl,gs_keys
            dec (hl)
            ld hl,gs_doorbits
            ld a,(roomidx)
            call set_bit
            ; fall into open_doors

open_doors:
            ld hl,room
            ld b,84
od_loop:    ld a,(hl)
            call tflag
            and TF_DOOR
            jr z,od_next
            ld (hl),0
od_next:    inc hl
            djnz od_loop
            ret

; b, c = two tiles: swap them all over the room
swap_pair:
            ld hl,room
            ld e,84
sp2_l:      ld a,(hl)
            cp b
            jr nz,sp2_1
            ld (hl),c
            jr sp2_n
sp2_1:      cp c
            jr nz,sp2_n
            ld (hl),b
sp2_n:      inc hl
            dec e
            jr nz,sp2_l
            ret

; the stage's beat: tiles 11 and 12 swap (rising lava, timed gates)
pulse_tick:
            ld a,(stg_pulse)
            or a
            ret z
            ld b,a
            ld a,(frame)
            and b
            ret nz
            ld a,(pulse_st)
            xor 1
            ld (pulse_st),a
            ld bc,$0B0C
            jp swap_pair

; a switch tile was struck. b, c = where
hit_switch:
            ld a,(sw_cool)
            or a
            ret nz
            ld a,24
            ld (sw_cool),a
            push ix
            ld a,b
            and $F8
            ld d,a
            ld a,c
            and $F8
            ld e,a
            ld a,E_PUFF
            call spawn
            jr c,hs_np
            ld (ix+4),8
hs_np:      pop ix
            ld a,(dark)
            or a
            jr z,hs_tog
            xor a                   ; a paper lamp: light this room for good
            ld (dark),a
            ld hl,gs_litbits
            ld a,(roomidx)
            jp set_bit
hs_tog:     ld a,(gs_switch)
            xor 1
            ld (gs_switch),a
            ld bc,$0D0E
            jp swap_pair

throw_shuriken:
            push af
            ld ix,ents              ; one shuriken at a time (two at best)
            ld b,NENTS
            ld c,0
            ld de,ES
ts_find:    ld a,(ix+0)
            cp E_SHURI
            jr nz,ts_n
            inc c
ts_n:       add ix,de
            djnz ts_find
            ld a,(gs_shlv)
            cp 2
            ld a,1
            jr c,ts_lim
            inc a
ts_lim:     cp c
            jr z,ts_none
            jr c,ts_none
            ld a,(px)
            ld d,a
            ld a,(py)
            ld e,a
            ld a,E_SHURI
            call spawn
            jr c,ts_none
            ld a,(pdir)
            ld (ix+3),a
            ld (ix+4),THROW_RANGE   ; range in frames
            ld a,(gs_shlv)
            or a
            jr z,ts_none
            ld (ix+4),THROW_RANGE2
ts_none:    pop af
            ret

; --- talking: 2nd next to a character or sign shows its pages
try_talk:
            call player_box         ; a box 4 px ahead of Jenkin
            ld a,(pdir)
            call dir_delta
            ld hl,boxa
            ld a,d
            add a,a
            add a,a
            add a,(hl)
            ld (hl),a
            inc hl
            ld a,e
            add a,a
            add a,a
            add a,(hl)
            ld (hl),a
            ld ix,ents
            ld b,NENTS
tt_l:       ld a,(ix+0)
            cp E_NPC
            jr nz,tt_n
            push bc
            call ent_box
            call box_overlap
            pop bc
            jr c,tt_yes
tt_n:       ld de,ES
            add ix,de
            djnz tt_l
            or a
            ret
tt_yes:     ld a,(ix+9)
            call talk_ptr
            ld de,16
            add hl,de
            ld b,(hl)               ; pages
            inc hl
tt_pg:      push bc
            push hl
            call msg_screen
            pop hl
tt_sk:      ld a,(hl)
            inc hl
            cp $FF
            jr nz,tt_sk
            pop bc
            djnz tt_pg
            scf
            ret
; a = talker number -> hl = its entry (16 bytes art, pages, texts)
talk_ptr:   ld hl,(stg_talk)
            inc hl                  ; skip the count
            or a
            ret z
            ld b,a
tp_l:       ld de,16
            add hl,de
            ld c,(hl)
            inc hl
tp_p:       ld a,(hl)
            inc hl
            cp $FF
            jr nz,tp_p
            dec c
            jr nz,tp_p
            djnz tp_l
            ret

; --- sword
; returns hl -> current swing entry (7 bytes: spr, sx, sy, bx, by, bw, bh)
sword_entry:
            ld a,(patk)
            ld c,0
            cp 10
            jr nc,se_ph
            inc c
            cp 7
            jr nc,se_ph
            inc c
se_ph:      ld a,(pdir)
            ld b,a
            add a,a
            add a,b                 ; dir*3
            add a,c                 ; + phase
            ld b,a
            add a,a
            add a,a
            add a,a
            sub b                   ; *7
            ld hl,swing_tab
            add a,l
            ld l,a
            adc a,h
            sub l
            ld h,a
            ret

swing_tab:
            ; facing down: right -> down-right -> down
            db 3, 8, 0,   7, 2, 8, 4
            db 7, 6, 6,   6, 6, 7, 7
            db 0, 0, 8,   2, 7, 4, 8
            ; facing up: left -> up-left -> up
            db 2,-8, 0,  -7, 2, 8, 4
            db 4,-6,-6,  -5,-5, 7, 7
            db 1, 0,-8,   2,-7, 4, 8
            ; facing left: up -> up-left -> left
            db 1, 0,-8,   2,-7, 4, 8
            db 4,-6,-6,  -5,-5, 7, 7
            db 2,-8, 0,  -7, 2, 8, 4
            ; facing right: up -> up-right -> right
            db 1, 0,-8,   2,-7, 4, 8
            db 5, 6,-6,   6,-5, 7, 7
            db 3, 8, 0,   7, 2, 8, 4

; sword box -> boxa
sword_box:
            call sword_entry
            inc hl
            inc hl
            inc hl
            ld a,(px)
            add a,(hl)
            ld (boxa),a
            inc hl
            ld a,(py)
            add a,(hl)
            ld (boxa+1),a
            inc hl
            ld a,(hl)
            ld (boxa+2),a
            inc hl
            ld a,(hl)
            ld (boxa+3),a
            ret

sword_hits:
            call sword_box
            ld a,(pdir)
            ld (hit_dir),a
            ld a,(gs_swlv)
            add a,SWORD_DMG
            ld (hitdmg),a
            jp hit_enemies

; the tile at the centre of the blade: cut it or strike it
sword_tile:
            call sword_box
            ld a,(boxa+2)
            srl a
            ld hl,boxa
            add a,(hl)
            ld b,a
            ld a,(boxa+3)
            srl a
            ld hl,boxa+1
            add a,(hl)
            ld c,a
            call tile_at
            call tflag
            bit 7,a
            jp nz,hit_switch
            and TF_CUT
            ret z
            ld (hl),0
            call rand
            and 3
            ret nz                  ; 1 in 4 bushes hides something
            ld a,b
            and $F8
            ld d,a
            ld a,c
            sub 8
            and $F8
            add a,8
            ld e,a
            call rand
            and 1
            add a,E_HEART           ; heart or gem
            push ix
            call spawn
            pop ix
            ret

; enemies hit by boxa take (hitdmg) damage. carry = something was hit
hit_enemies:
            push ix
            ld ix,ents
            ld b,NENTS
            ld c,0                  ; hit count
he_loop:    push bc
            ld a,(ix+0)
            or a
            jr z,he_next
            cp E_BOSS+1
            jr nc,he_next
            ld a,(ix+6)
            or a
            jr nz,he_next
            ld a,(ix+8)
            bit 7,a
            jr nz,he_next           ; hidden
            ld a,(ix+0)
            cp E_BOSS
            jr nz,he_vis
            ld a,(f_shut)           ; no hurting it before the gates shut
            or a
            jr z,he_next
            ld a,(b_hide)
            or a
            jr nz,he_next
he_vis:     call ent_box
            call box_overlap
            jr nc,he_next
            pop bc
            inc c
            push bc
            call he_one
he_next:    ld de,ES
            add ix,de
            pop bc
            djnz he_loop
            pop ix
            ld a,c
            cp 1                    ; carry if c == 0
            ccf
            ret

he_one:     ld a,(ix+0)
            cp E_BOSS
            jr z,he_boss
            call get_edef           ; armored front?
            inc hl
            inc hl
            inc hl
            ld a,(hl)
            and EF_ARMOR
            jr z,he_dmg
            ld a,(ix+3)
            xor 1
            ld b,a
            ld a,(hit_dir)
            cp b
            jr z,he_clank
he_dmg:     ld a,(hit_dir)
            ld (ix+7),a
            ld (ix+6),10
            ld a,(hitdmg)
            ld b,a
            ld a,(ix+5)
            sub b
            jr c,he_hp0
            jr z,he_hp0
            ld (ix+5),a
            ret
he_hp0:     jp ent_kill
he_clank:   ld (ix+6),6             ; blocked: Jenkin is pushed back
            ld a,(hit_dir)
            xor 1
            ld (pkdir),a
            ld a,4
            ld (pknock),a
            ret
he_boss:    ld a,(stg_bflags)
            and BF_STUN
            jr z,he_b1
            ld a,(b_stun)
            or a
            jr z,he_clank
he_b1:      ld (ix+6),30
            ld a,(hitdmg)
            ld b,a
            ld a,(ix+5)
            sub b
            jr c,he_bk
            jr z,he_bk
            ld (ix+5),a
            ld a,(b_pat)            ; struck while stalking: it reacts
            or a
            push af
            call z,boss_next
            pop af
            ld a,(ix+5)
            ; next phase?
            ld c,0
            ld hl,stg_bph2
            cp (hl)
            jr z,he_p2
            jr nc,he_ph
he_p2:      inc c
            inc hl
            cp (hl)
            jr z,he_p3
            jr nc,he_ph
he_p3:      inc c
he_ph:      ld a,(b_phase)
            cp c
            ret z
            ld a,c
            ld (b_phase),a
            xor a
            ld (b_ip),a
            ld (b_hide),a
            jp boss_next
he_bk:      xor a
            ld (ix+5),a
            ; fall into ent_kill

ent_kill:
            ld a,(ix+0)
            cp E_BOSS
            jr z,ek_boss
            call rand
            and 7
            ld c,E_HEART
            cp 1
            jr c,ek_set             ; 1/8 heart
            ld c,E_GEM
            cp 4
            jr c,ek_set             ; 3/8 gem
            ld c,0
ek_set:     ld (ix+7),c
            jr ek_puff
ek_boss:    ld a,1
            ld (gs_boss),a
            xor a
            ld (b_hide),a
            ld (b_stun),a
            ld (ix+7),E_BELL
            push ix                 ; clear the arena of foes and shots
            ld hl,ents
            ld b,NENTS
ek_cl:      ld a,(hl)
            cp E_BOSS
            jr z,ek_cn
            ld (hl),0
ek_cn:      ld de,ES
            add hl,de
            djnz ek_cl
            pop ix
            call unpack_room        ; the exits open again
            ld a,(ix+1)
            add a,4
            ld (ix+1),a
            ld a,(ix+2)
            add a,4
            ld (ix+2),a
ek_puff:    ld (ix+0),E_PUFF
            ld (ix+4),12
            ld (ix+6),0
            ld (ix+8),0
            ret

; ---------------------------------------------------------------------
check_shutter:
            ld a,(stg_broom)
            ld b,a
            ld a,(roomidx)
            cp b
            ret nz
            ld a,(gs_boss)
            or a
            ret nz
            ld a,(f_shut)
            or a
            ret nz
            ld a,(px)               ; one step in from the edge is enough
            cp 8
            ret c
            cp 81
            ret nc
            ld a,(py)
            cp 16
            ret c
            cp 49
            ret nc
            ld a,1
            ld (f_shut),a
            ld a,(px)               ; a fall now puts him back here, inside
            ld (entry_x),a
            ld a,(py)
            ld (entry_y),a
            ld hl,ents              ; the boss starts at the far (top) end
            ld b,NENTS
            ld de,ES
cs_fb:      ld a,(hl)
            cp E_BOSS
            jr nz,cs_fn
            inc hl
            inc hl
            ld (hl),16
            jr cs_fd
cs_fn:      add hl,de
            djnz cs_fb
cs_fd:
            ld hl,room              ; every open edge tile becomes a shutter
            ld b,12
            ld de,1
            call shut_line
            ld hl,room+72
            ld b,12
            ld de,1
            call shut_line
            ld hl,room
            ld b,7
            ld de,12
            call shut_line
            ld hl,room+11
            ld b,7
            ld de,12
            call shut_line
            xor a
            ld (b_ip),a
            ld (b_phase),a
            ld (b_hide),a
            ld (b_stun),a
            ld (b_sub),a
            ld a,7                  ; wait a moment, then the script
            ld (b_pat),a
            ld a,50                 ; a breath before the fight starts
            ld (b_cnt),a
            ld hl,(stg_tboss)
            jp msg_screen
shut_line:  ld a,(hl)
            call tflag
            and TF_SOLID
            jr nz,sl_n
            ld a,(stg_shut)
            ld (hl),a
sl_n:       add hl,de
            djnz shut_line
            ret

check_shrine:
            ld a,(px)
            add a,4
            ld b,a
            ld a,(py)
            add a,4
            ld c,a
            call tile_at
            call tflag
            and TF_SHRINE
            jr nz,cs_on
            ld (on_shrine),a
            ret
cs_on:      ld a,(on_shrine)
            or a
            ret nz
            inc a
            ld (on_shrine),a
            ld a,(roomidx)
            ld (gs_cproom),a
            ld a,b
            and $F8
            ld (gs_cpx),a
            ld a,c
            sub 8
            and $F8
            add a,8
            ld (gs_cpy),a
            ld a,(gs_maxhp)
            ld (php),a
            call save_game
            ld hl,txt_shrine
            jp msg_screen

; ===================================================================== rooms
; a = room index -> hl = its 43 bytes
room_ptr:
            ld hl,(stg_rooms)
            ld de,43
            or a
            ret z
            ld b,a
rp_l:       add hl,de
            djnz rp_l
            ret

; room (roomidx) -> room buffer, with its doors, switch and beat applied
unpack_room:
            ld a,(roomidx)
            call room_ptr
            ld de,room
            ld b,42
ur_l:       ld a,(hl)
            rrca
            rrca
            rrca
            rrca
            and $0F
            ld (de),a
            inc de
            ld a,(hl)
            and $0F
            ld (de),a
            inc de
            inc hl
            djnz ur_l
            ld a,(hl)
            ld (rprops),a
            ld hl,gs_doorbits
            ld a,(roomidx)
            call test_bit
            call nz,open_doors
            ld a,(gs_switch)
            or a
            ld bc,$0D0E
            call nz,swap_pair
            ld a,(pulse_st)
            or a
            ld bc,$0B0C
            call nz,swap_pair
            ret

load_room:
            ld a,(roomy)
            ld b,a
            ld a,(stg_w)
            ld c,a
            ld a,(roomx)
            inc b
            jr lr_c
lr_m:       add a,c
lr_c:       djnz lr_m
            ld (roomidx),a
            ld hl,gs_visbits        ; remember this room for the map
            call set_bit
            call unpack_room
            xor a
            ld (f_shut),a
            ld (pslide),a
            ld a,(px)
            ld (entry_x),a
            ld a,(py)
            ld (entry_y),a
            ld a,(rprops)           ; dark, unless its lamp is lit
            and 16
            jr z,lr_dk
            ld hl,gs_litbits
            ld a,(roomidx)
            call test_bit
            ld a,0
            jr nz,lr_dk
            inc a
lr_dk:      ld (dark),a
            ld hl,ents
            ld b,NENTS*ES
            xor a
lr_clr:     ld (hl),a
            inc hl
            djnz lr_clr
            ld hl,(stg_ents)        ; walk to this room's list
            ld a,(roomidx)
            or a
            jr z,lr_got
            ld c,a
lr_skip:    ld a,(hl)
            ld b,a
            add a,a
            add a,b
            inc a
            add a,l
            ld l,a
            adc a,h
            sub l
            ld h,a
            dec c
            jr nz,lr_skip
lr_got:     ld a,(hl)
            inc hl
            or a
            ret z
            ld b,a
lr_spawn:   push bc
            ld a,(hl)
            inc hl
            ld d,(hl)
            inc hl
            ld e,(hl)
            inc hl
            push hl
            call spawn_tile
            pop hl
            pop bc
            djnz lr_spawn
            ret

; a = type, d = tile x, e = tile y
spawn_tile:
            cp E_NPC                ; 16 + n: talking character n
            jr c,st_0
            sub E_NPC
            push af
            ld a,E_NPC
            call st_0
            pop bc
            ret c
            ld (ix+9),b
            ret
st_0:       ld c,a
            cp E_KEY
            jr nz,st_1
            ld hl,gs_keybits
            jr st_bit
st_1:       cp E_VESSEL
            jr z,st_v
            cp E_STASH
            jr nz,st_2
st_v:       ld hl,gs_vesbits
st_bit:     ld a,(roomidx)
            call test_bit
            ret nz
            jr st_3
st_2:       cp E_BOSS
            jr nz,st_3
            ld a,(gs_boss)
            or a
            ret nz
st_3:       ld a,d
            add a,a
            add a,a
            add a,a
            ld d,a
            ld a,e
            add a,a
            add a,a
            add a,a
            add a,8
            ld e,a
            ld a,c
            ; fall into spawn

; a = type, d = x, e = y. -> ix = new entity, carry if no free slot
spawn:
            push hl
            push bc
            ld c,a
            ld ix,ents
            ld b,NENTS
sp_find:    ld a,(ix+0)
            or a
            jr z,sp_got
            push de
            ld de,ES
            add ix,de
            pop de
            djnz sp_find
            pop bc
            pop hl
            scf
            ret
sp_got:     ld (ix+0),c
            ld (ix+1),d
            ld (ix+2),e
            call rand
            and 3
            ld (ix+3),a
            call rand
            and 31
            add a,8
            ld (ix+4),a
            call rand
            and 63
            add a,30
            ld (ix+9),a
            xor a
            ld (ix+6),a
            ld (ix+7),a
            ld (ix+8),a
            inc a
            ld (ix+5),a
            ld a,c
            cp E_BOSS
            jr nz,sp_1
            ld a,(stg_bhp)
            ld (ix+5),a
            jr sp_done
sp_1:       cp E_BOULDER
            jr nz,sp_2
            ld (ix+3),0             ; boulders roll down from where they start
            ld (ix+7),e
            ld (ix+9),d
            jr sp_done
sp_2:       cp E_BOSS
            jr nc,sp_done
            call get_edef
            inc hl
            ld a,(hl)
            ld (ix+5),a
sp_done:    pop bc
            pop hl
            or a
            ret

; ix = enemy (type 1..4) -> hl = its 4-byte description
get_edef:
            ld a,(ix+0)
            dec a
            add a,a
            add a,a
            ld hl,stg_edef
            add a,l
            ld l,a
            adc a,h
            sub l
            ld h,a
            ret

; ===================================================================== entities
update_ents:
            ld ix,ents
            ld b,NENTS
ue_loop:    push bc
            ld a,(ix+0)
            or a
            call nz,ue_dispatch
            ld de,ES
            add ix,de
            pop bc
            djnz ue_loop
            ret

ue_dispatch:
            cp E_BOSS
            jp c,ai_enemy
            jp z,ai_boss
            cp E_PUFF
            jp z,ai_puff
            cp E_SHURI
            jp z,ai_shuri
            cp E_SHOT
            jp z,ai_shot
            cp E_BOULDER
            jp z,ai_boulder
            cp E_NPC
            ret nc                  ; characters just stand there
            jp ai_pickup

; ---- enemies: shared part
ai_enemy:
            call get_edef
            ld a,(hl)
            ld (cur_beh),a
            inc hl
            inc hl
            ld a,(hl)
            ld (cur_spd),a
            inc hl
            ld a,(hl)
            ld (cur_flg),a
            and EF_FLY
            ld a,TF_SOLID
            jr nz,ae_1
            ld a,TF_SOLID+TF_HURT
ae_1:       ld (smask),a
            call ent_hurt
            jr c,ae_touch
            ld a,(cur_beh)
            or a
            call z,beh_hop
            ld a,(cur_beh)
            dec a
            call z,beh_float
            ld a,(cur_beh)
            cp 2
            call z,beh_walk
            ld a,(cur_beh)
            cp 3
            call z,beh_charge
            ld a,(cur_beh)
            cp 4
            call z,beh_turret
            ld a,(cur_beh)
            cp 5
            call z,beh_tele
            ld a,(cur_beh)
            cp 6
            call z,beh_dive
ae_touch:   ld a,(ix+8)
            bit 7,a
            ret nz
            jp ent_touch

; move now? z = yes (frame & speed mask == 0)
spd_ok:     ld a,(cur_spd)
            ld b,a
            ld a,(frame)
            and b
            ret

; new direction: half the time toward Jenkin
pick_dir:
            call dir_to_player
            ld c,a
            call rand
            and 1
            ld a,c
            jr z,pd_set
            call rand
            and 3
pd_set:     ld (ix+3),a
            call rand
            and 31
            add a,10
            ld (ix+4),a
            ret

; kappa: hops toward Jenkin
beh_hop:
            dec (ix+4)
            call z,pick_dir
            ld a,(frame)            ; 8 frames moving, 8 resting
            and 8
            ret nz
            call spd_ok
            ret nz
            ld a,(ix+3)
            call ent_step
            ret nc
            ld (ix+4),1
            ret

; walkers: march, turn at walls, sometimes shoot
beh_walk:
            dec (ix+4)
            jr nz,bw_move
            call pick_dir
            ld a,(cur_flg)
            and EF_SHOOT
            jr z,bw_move
            call rand
            and 1
            call z,ent_shoot
bw_move:    call spd_ok
            ret nz
            ld a,(ix+3)
            call ent_step
            ret nc
            call rand
            and 3
            ld (ix+3),a
            ret

; floaters: hover, then drift on a bouncing diagonal
beh_float:
            dec (ix+4)
            jr nz,fl_mv
            call rand
            and 3
            ld (ix+3),a
            call rand
            and 63
            add a,20
            ld (ix+4),a
fl_mv:      ld a,(frame)
            and 16
            ret nz
            call spd_ok
            ret nz
            ld a,(ix+3)
            and 1
            ld a,3
            jr z,fl_x
            ld a,2
fl_x:       call ent_step
            jr nc,fl_y
            ld a,(ix+3)
            xor 1
            ld (ix+3),a
fl_y:       ld a,(ix+3)
            and 2
            ld a,0
            jr z,fl_y2
            ld a,1
fl_y2:      call ent_step
            ret nc
            ld a,(ix+3)
            xor 2
            ld (ix+3),a
            ret

; chargers: wander; when in line with Jenkin, rush him
beh_charge:
            ld a,(ix+8)
            or a
            jr nz,bc_dash
            call bw_move
            dec (ix+4)
            call z,pick_dir
            ld a,(px)
            sub (ix+1)
            call abs_a
            cp 5
            jr c,bc_al
            ld a,(py)
            sub (ix+2)
            call abs_a
            cp 5
            ret nc
bc_al:      ld a,(frame)
            and 3
            ret nz
            call dir_to_player
            ld (ix+3),a
            ld (ix+8),1
            ld (ix+9),40
            ret
bc_dash:    dec a
            jr nz,bc_rest
            dec (ix+9)
            jr z,bc_stop
            ld a,(ix+3)
            call ent_step
            jr c,bc_stop
            ld a,(ix+3)
            call ent_step
            ret nc
bc_stop:    ld (ix+8),2
            ld (ix+9),30
            ret
bc_rest:    dec (ix+9)
            ret nz
            ld (ix+8),0
            ret

; turrets: stand still, fire along a row or column
beh_turret:
            dec (ix+4)
            ret nz
            call rand
            and 31
            add a,50
            ld (ix+4),a
            call dir_to_player
            ld hl,d4to8
            add a,l
            ld l,a
            adc a,h
            sub l
            ld h,a
            ld a,(hl)
            jp ent_shot_dir

; kitsune: show, throw foxfire, vanish, appear somewhere else
beh_tele:
            ld a,(ix+8)
            or a
            jr nz,bt_hid
            dec (ix+4)
            ld a,(ix+4)
            cp 30
            call z,ent_shoot
            ld a,(ix+4)
            or a
            ret nz
            ld (ix+8),$81
            ld (ix+4),40
            ret
bt_hid:     dec (ix+4)
            ret nz
            ld hl,offs_small
            call rand_spot
            ld (ix+1),d
            ld (ix+2),e
            ld (ix+8),0
            ld (ix+4),70
            ret

; tengu: float, then dive at Jenkin in a straight line
beh_dive:
            ld a,(ix+8)
            or a
            jr nz,bd_act
            call beh_float
            dec (ix+9)
            ret nz
            call aim8
            ld (ix+3),a
            ld (ix+8),1
            ld (ix+4),22
            ret
bd_act:     dec a
            jr nz,bd_rest
            dec (ix+4)
            jr z,bd_end
            ld a,(ix+3)
            call ent_step8
            jr c,bd_end
            ld a,(ix+3)
            call ent_step8
            ret nc
bd_end:     ld (ix+8),2
            ld (ix+4),25
            ld a,(ix+3)             ; back to a float direction
            and 3
            ld (ix+3),a
            ret
bd_rest:    dec (ix+4)
            ret nz
            ld (ix+8),0
            call rand
            and 63
            add a,50
            ld (ix+9),a
            ld (ix+4),20
            ret

; ---- shots
; fire one shot from ix at Jenkin
ent_shoot:
            call aim8
            ; fall into ent_shot_dir
; a = dir8: fire one shot from ix
ent_shot_dir:
            ld b,a
            ld a,(ix+1)
            ld d,a
            ld a,(ix+2)
            ld e,a
            ld a,(ix+0)
            cp E_BOSS
            jr nz,esd_1
            ld a,d
            add a,4
            ld d,a
            ld a,e
            add a,4
            ld e,a
esd_1:      ld a,b
            ; fall into spawn_shot
; a = dir8, d, e = where. keeps ix
spawn_shot:
            push ix
            push af
            ld a,E_SHOT
            call spawn
            pop bc
            jr c,ss_no
            ld a,b
            call dir8_vec
            ld a,d
            add a,a
            ld (ix+3),a
            ld a,e
            add a,a
            ld (ix+7),a
            ld (ix+4),70
ss_no:      pop ix
            ret

; a flame that stays put (d, e = where)
spawn_flame:
            push ix
            ld a,E_SHOT
            call spawn
            jr c,sf_no
            ld (ix+3),0
            ld (ix+7),0
            ld (ix+4),60
sf_no:      pop ix
            ret

ai_shot:
            dec (ix+4)
            jr z,shot_gone
            ld a,(ix+1)
            add a,(ix+3)
            ld (ix+1),a
            ld a,(ix+2)
            add a,(ix+7)
            ld (ix+2),a
            ld a,(ix+1)
            cp 92
            jr nc,shot_gone
            ld a,(ix+2)
            cp 6
            jr c,shot_gone
            cp 60
            jr nc,shot_gone
            ld a,(ix+3)
            or (ix+7)
            jr z,shot_t
            ld a,TF_SOLID
            ld (smask),a
            ld a,(ix+1)
            add a,4
            ld b,a
            ld a,(ix+2)
            add a,4
            ld c,a
            call solid_at
            jr nz,shot_gone
shot_t:     call ent_touch
            ret nc
shot_gone:  ld (ix+0),0
            ret

ai_boulder:
            ld a,TF_SOLID
            ld (smask),a
            ld a,(gs_switch)        ; a struck switch holds the boulders
            or a
            jr nz,abl_t
            xor a
            call ent_step
            jr c,abl_re
            xor a
            call ent_step
            jr nc,abl_t
abl_re:     ld a,(ix+9)
            ld (ix+1),a
            ld a,(ix+7)
            ld (ix+2),a
abl_t:      jp ent_touch

; ---- the oni lord
ai_boss:
            ld a,(ix+6)
            or a
            jr z,ab_0
            dec (ix+6)
ab_0:       ld a,(f_shut)
            or a
            ret z                   ; asleep until the arena closes
            ld a,(stg_bflags)
            and BF_FLY
            ld a,TF_SOLID
            jr nz,ab_m
            ld a,TF_SOLID+TF_HURT
ab_m:       ld (smask),a
            ld a,(stg_bspd)
            ld (cur_spd),a
            ld a,(b_stun)
            or a
            jr z,ab_1
            dec a
            ld (b_stun),a
            jp ent_touch
ab_1:       ld a,(b_pat)
            or a
            jp z,bp_stalk
            dec a
            jp z,bp_charge
            dec a
            jp z,bp_shoot
            dec a
            jp z,bp_ring
            dec a
            jp z,bp_hide
            dec a
            jp z,bp_summon
            dec a
            jp z,bp_leap
            ; 7: wait
bp_wait:    ld hl,b_cnt
            dec (hl)
            call z,boss_next
            jp ab_touch

; next step of the script for this phase
boss_next:
            ld a,(b_phase)
            add a,a
            ld hl,stg_scr
            add a,l
            ld l,a
            adc a,h
            sub l
            ld h,a
            ld e,(hl)
            inc hl
            ld d,(hl)
            ex de,hl
            ld a,(b_ip)
            add a,l
            ld l,a
            adc a,h
            sub l
            ld h,a
            ld a,(hl)
            cp $FF
            jr nz,bn_1
            xor a
            ld (b_ip),a
            jr boss_next
bn_1:       ld (b_pat),a
            inc hl
            ld a,(hl)
            ld (b_cnt),a
            ld hl,b_ip
            inc (hl)
            inc (hl)
            xor a
            ld (b_sub),a
            ld (b_tim),a
            ret

ab_touch:   ld a,(b_hide)
            or a
            ret nz
            jp ent_touch

; 0: walk toward Jenkin for (b_cnt) frames
bp_stalk:   ld hl,b_cnt
            dec (hl)
            jr nz,bs_1
            call boss_next
            jp ab_touch
bs_1:       call spd_ok
            jp nz,ab_touch
            call dir_to_player
            ld (ix+3),a
            call ent_step
            jp ab_touch

; 1: paw the ground, then charge until a wall; stunned there
bp_charge:  ld a,(b_sub)
            or a
            jr nz,bc_go
            ld hl,b_tim
            inc (hl)
            ld a,(hl)
            cp 18
            jp c,ab_touch
            call dir_to_player
            ld (ix+3),a
            ld a,1
            ld (b_sub),a
            ld a,70
            ld (b_tim),a
            jp ab_touch
bc_go:      ld a,(stg_bflags)
            and BF_TRAIL
            jr z,bc_nt
            ld a,(frame)
            and 3
            jr nz,bc_nt
            ld a,(ix+1)
            add a,4
            ld d,a
            ld a,(ix+2)
            add a,4
            ld e,a
            call spawn_flame
bc_nt:      ld hl,b_tim
            dec (hl)
            jr z,bc_wall
            ld b,3
bc_st:      push bc
            ld a,(ix+3)
            call ent_step
            pop bc
            jr c,bc_wall
            djnz bc_st
            jp ab_touch
bc_wall:    ld a,40
            ld (b_stun),a
            call boss_next
            jp ab_touch

; 2: (b_cnt) volleys of three shots
bp_shoot:   ld a,(b_sub)
            or a
            jr nz,bsh_1
            inc a
            ld (b_sub),a
            ld a,12
            ld (b_tim),a
bsh_1:      ld hl,b_tim
            dec (hl)
            jr nz,bsh_m
            ld (hl),24
            call aim8
            push af
            dec a
            call ent_shot_dir
            pop af
            push af
            call ent_shot_dir
            pop af
            inc a
            call ent_shot_dir
            ld hl,b_cnt
            dec (hl)
            call z,boss_next
bsh_m:      ld a,(frame)            ; drift slowly while shooting
            and 7
            jp nz,ab_touch
            call dir_to_player
            call ent_step
            jp ab_touch

; 3: a ring of eight shots, then a pause
bp_ring:    ld b,8
br_l:       push bc
            ld a,b
            call ent_shot_dir
            pop bc
            djnz br_l
            ld a,7
            ld (b_pat),a
            ld a,30
            ld (b_cnt),a
            jp ab_touch

; 4: sink out of sight, come up somewhere else
bp_hide:    ld a,1
            ld (b_hide),a
            ld hl,b_cnt
            dec (hl)
            ret nz
            ld hl,offs_big
            call rand_spot
            ld (ix+1),d
            ld (ix+2),e
            xor a
            ld (b_hide),a
            jp boss_next

; 5: call (b_cnt) helpers, then a pause
bp_summon:  ld a,(b_cnt)
            ld b,a
bsu_l:      push bc
            ld hl,offs_small
            call rand_spot
            ld a,(stg_bsum)
            push ix
            call spawn
            pop ix
            pop bc
            djnz bsu_l
            ld a,7
            ld (b_pat),a
            ld a,30
            ld (b_cnt),a
            jp ab_touch

; 6: leap at Jenkin in a straight line, land stunned
bp_leap:    ld a,(b_sub)
            or a
            jr nz,bl_go
            inc a
            ld (b_sub),a
            call aim8
            ld (ix+3),a
            ld a,30
            ld (b_tim),a
bl_go:      ld hl,b_tim
            dec (hl)
            jr z,bl_land
            ld a,TF_SOLID
            ld (smask),a
            ld a,(ix+3)
            call ent_step8
            jr c,bl_land
            ld a,(ix+3)
            call ent_step8
            jr c,bl_land
            ld a,(ix+3)
            call ent_step8
            jp nc,ab_touch
bl_land:    ld a,(ix+3)
            and 3
            ld (ix+3),a
            ld a,30
            ld (b_stun),a
            call boss_next
            jp ab_touch

; hl = offset list (entity size). -> d, e: a free spot away from Jenkin
rand_spot:
            ld (tmpw),hl
            ld a,(ix+1)
            ld d,a
            ld a,(ix+2)
            ld e,a
            ld b,16
rsp_l:      push bc
            push de
            call rand
            and 7
            add a,2
            add a,a
            add a,a
            add a,a
            ld b,a
            call rand
            and 3
            inc a
            add a,a
            add a,a
            add a,a
            add a,8
            ld c,a
            ld a,(px)               ; not right on top of Jenkin
            sub b
            call abs_a
            cp 20
            jr nc,rsp_far
            ld a,(py)
            sub c
            call abs_a
            cp 20
            jr c,rsp_no
rsp_far:    ld hl,(tmpw)
            call box_free
            jr c,rsp_no
            pop de
            pop de
            ld d,b
            ld e,c
            ret
rsp_no:     pop de
            pop bc
            djnz rsp_l
            ret

ai_puff:
            dec (ix+4)
            ret nz
            ld a,(ix+7)
            ld (ix+0),a
            ld (ix+6),0
            ret

ai_shuri:
            dec (ix+4)
            jr z,sh_gone
            ld a,TF_SOLID
            ld (smask),a
            ld b,2
            ld a,(gs_shlv)
            or a
            jr z,sh_mv
            inc b
sh_mv:      push bc
            ld a,(ix+3)
            call ent_step
            pop bc
            jr c,sh_block
            djnz sh_mv
            ld a,(ix+1)
            inc a
            ld (boxa),a
            ld a,(ix+2)
            inc a
            ld (boxa+1),a
            ld a,6
            ld (boxa+2),a
            ld (boxa+3),a
            ld a,(ix+3)
            ld (hit_dir),a
            ld a,1
            ld (hitdmg),a
            call hit_enemies
            ret nc
            ld a,(gs_shlv)          ; steel shuriken fly on through
            or a
            ret nz
sh_gone:    ld (ix+0),0
            ret
sh_block:   ld a,(ix+3)             ; hit a wall: was it a switch?
            call dir_delta
            ld a,d
            add a,a
            add a,a
            add a,d
            add a,(ix+1)
            add a,4
            ld b,a
            ld a,e
            add a,a
            add a,a
            add a,e
            add a,(ix+2)
            add a,4
            ld c,a
            call tile_at
            call tflag
            bit 7,a
            call nz,hit_switch
            jr sh_gone

ai_pickup:
            call player_box
            call ent_box
            call box_overlap
            ret nc
            ld a,(ix+0)
            ld (ix+0),0
            cp E_HEART
            jr nz,pk_1
            ld a,(gs_maxhp)
            ld b,a
            ld a,(php)
            cp b
            ret nc
            inc a
            ld (php),a
            ret
pk_1:       cp E_GEM
            jr nz,pk_2
            ld a,1
            jp add_gems
pk_2:       cp E_KEY
            jr nz,pk_3
            ld hl,gs_keys
            inc (hl)
            ld hl,gs_keybits
            ld a,(roomidx)
            call set_bit
            ld hl,txt_key
            jp msg_screen
pk_3:       cp E_VESSEL
            jr nz,pk_4
            ld hl,gs_vesbits
            ld a,(roomidx)
            call set_bit
            ld hl,gs_maxhp
            ld a,(hl)
            cp MAX_HP
            jr nc,pk_3b
            inc (hl)
pk_3b:      ld a,(hl)
            ld (php),a
            ld hl,txt_vessel
            jp msg_screen
pk_4:       cp E_STASH
            jr nz,pk_5
            ld hl,gs_vesbits
            ld a,(roomidx)
            call set_bit
            ld hl,txt_stash
            call msg_screen
            ld a,STASH_GEMS
            jp add_gems
pk_5:       ld a,1                  ; shrine bell
            ld (f_seal),a
            ret

; a = gems to add. Reaching a milestone earns an upgrade
add_gems:
            ld hl,(gs_gems)
            ld e,a
            ld d,0
            add hl,de
            ld de,999
            push hl
            or a
            sbc hl,de
            pop hl
            jr c,ag_1
            ex de,hl
ag_1:       ld (gs_gems),hl
ms_check:
            ld a,(gs_ms)
            cp NMS
            ret nc
            call ms_ptr
            ld e,(hl)
            inc hl
            ld d,(hl)
            inc hl
            push hl
            ld hl,(gs_gems)
            or a
            sbc hl,de
            pop hl
            ret c
            ld a,(hl)               ; reward: 0 sword, 1 heart, 2 throw
            inc hl
            ld e,(hl)
            inc hl
            ld d,(hl)
            push de                 ; its message
            ld hl,gs_ms
            inc (hl)
            ld hl,gs_swlv
            or a
            jr z,ms_up
            ld hl,gs_shlv
            cp 2
            jr z,ms_up
            ld hl,gs_maxhp          ; a heart
            ld a,(hl)
            cp MAX_HP
            jr nc,ms_h
ms_up:      inc (hl)
ms_h:       ld a,(gs_maxhp)
            ld (php),a
            pop hl
            call msg_screen
            jr ms_check
; a = milestone -> hl = its entry in ms_tab (dw gems, db reward, dw text)
ms_ptr:     ld l,a
            ld h,0
            ld e,l
            ld d,h
            add hl,hl
            add hl,hl
            add hl,de
            ld de,ms_tab
            add hl,de
            ret

; knockback while hurt. carry = entity is busy being hurt
ent_hurt:
            ld a,(ix+6)
            or a
            ret z
            dec (ix+6)
            ld a,(ix+6)
            cp 4
            jr c,eh_done
            ld a,(ix+7)
            call ent_step
            ld a,(ix+7)
            call ent_step
eh_done:    scf
            ret

; a = dir. move the entity 1 px if free (smask). carry = blocked
ent_step:
            call dir_delta
            jr ent_move
; a = dir8. move one step on a diagonal or straight
ent_step8:
            call dir8_vec
ent_move:
            ld a,(ix+1)
            add a,d
            ld b,a
            ld a,(ix+2)
            add a,e
            ld c,a
            call ent_offs
            call box_free
            ret c
            ld (ix+1),b
            ld (ix+2),c
            ret

ent_offs:   ld hl,offs_small
            ld a,(ix+0)
            cp E_BOSS
            jr nz,eo_1
            ld hl,offs_big
eo_1:       cp E_SHURI
            ret nz
            ld hl,offs_tiny
            ret

offs_small: db 1,6,$FF
offs_big:   db 1,8,14,$FF
offs_tiny:  db 3,4,$FF

; d, e = Jenkin minus entity (boss: from its middle)
to_player:
            ld a,(px)
            sub (ix+1)
            ld d,a
            ld a,(py)
            sub (ix+2)
            ld e,a
            ld a,(ix+0)
            cp E_BOSS
            ret nz
            ld a,d
            sub 4
            ld d,a
            ld a,e
            sub 4
            ld e,a
            ret

; a = direction from entity toward Jenkin (major axis)
dir_to_player:
            call to_player
            ld a,d
            call abs_a
            ld h,a
            ld a,e
            call abs_a
            cp h
            jr nc,dtp_v
            ld a,3
            bit 7,d
            ret z
            dec a
            ret
dtp_v:      xor a
            bit 7,e
            ret z
            inc a
            ret
abs_a:      bit 7,a
            ret z
            neg
            ret

; a = dir8 from entity toward Jenkin
aim8:
            call to_player
            ld a,d
            call abs_a
            ld h,a                  ; |dx|
            ld a,e
            call abs_a
            ld l,a                  ; |dy|
            add a,a
            cp h
            jr nc,am_1
            xor a                   ; mostly sideways: E or W
            bit 7,d
            ret z
            ld a,4
            ret
am_1:       ld a,h
            add a,a
            cp l
            jr nc,am_2
            ld a,2                  ; mostly up/down: S or N
            bit 7,e
            ret z
            ld a,6
            ret
am_2:       bit 7,d                 ; diagonal
            jr nz,am_w
            ld a,1
            bit 7,e
            ret z
            ld a,7
            ret
am_w:       ld a,3
            bit 7,e
            ret z
            ld a,5
            ret

; hurt Jenkin if he touches ix. carry = he was hit
ent_touch:
            ld a,(pinv)
            or a
            ret nz
            call player_box
            call ent_box
            call box_overlap
            ret nc
            ld a,TOUCH_DMG
            call hurt_player
            ld a,INV_TIME
            ld (pinv),a
            ld a,KNOCK_TIME
            ld (pknock),a
            xor a
            ld (patk),a
            call dir_to_player
            ld (pkdir),a
            scf
            ret

player_box:
            ld a,(px)
            inc a
            ld (boxa),a
            ld a,(py)
            inc a
            ld (boxa+1),a
            ld a,6
            ld (boxa+2),a
            ld (boxa+3),a
            ret

ent_box:
            ld c,1
            ld b,6
            ld a,(ix+0)
            cp E_BOSS
            jr nz,eb_1
            ld b,14
eb_1:       cp E_SHOT
            jr nz,eb_2
            ld bc,$0402
eb_2:       ld a,(ix+1)
            add a,c
            ld (boxb),a
            ld a,(ix+2)
            add a,c
            ld (boxb+1),a
            ld a,b
            ld (boxb+2),a
            ld (boxb+3),a
            ret

; carry if boxa and boxb overlap
box_overlap:
            push bc
            ld a,(boxb)
            ld b,a
            ld a,(boxb+2)
            add a,b
            ld b,a
            ld a,(boxa)
            cp b
            jr nc,bo_no
            ld a,(boxa)
            ld b,a
            ld a,(boxa+2)
            add a,b
            ld b,a
            ld a,(boxb)
            cp b
            jr nc,bo_no
            ld a,(boxb+1)
            ld b,a
            ld a,(boxb+3)
            add a,b
            ld b,a
            ld a,(boxa+1)
            cp b
            jr nc,bo_no
            ld a,(boxa+1)
            ld b,a
            ld a,(boxa+3)
            add a,b
            ld b,a
            ld a,(boxb+1)
            cp b
bo_no:      pop bc
            ret                     ; carry set only by the last cp

; ===================================================================== map tests
; b = x, c = y (screen pixels) -> a = tile, hl = pointer. keeps bc, de
tile_at:
            ld a,b
            cp 96
            jr nc,ta_out
            ld a,c
            sub 8
            jr c,ta_out
            cp 56
            jr nc,ta_out
            and $F8
            ld l,a
            rrca
            add a,l
            ld l,a
            ld a,b
            rrca
            rrca
            rrca
            and $1F
            add a,l
            ld hl,room
            add a,l
            ld l,a
            adc a,h
            sub l
            ld h,a
            ld a,(hl)
            ret
ta_out:     ld hl,dummytile
            ld a,15
            ret

; b = x, c = y. nz if blocked for the current mover (smask). keeps bc, de
solid_at:
            call tile_at
            call tflag
            ld hl,smask
            and (hl)
            ret

; b = x, c = y of an 8x8 (or 16x16) box, hl = offset list.
; carry if any test point is blocked. keeps bc
box_free:
            push bc
            push de
            ld (bf_tab),hl
            ld (bf_base),bc         ; (bf_base) = y, (bf_base+1) = x
            ex de,hl
bf_y:       ld a,(de)
            cp $FF
            jr z,bf_ok
            ld hl,bf_base
            add a,(hl)
            ld c,a
            ld hl,(bf_tab)
bf_x:       ld a,(hl)
            cp $FF
            jr z,bf_yn
            push hl
            ld hl,bf_base+1
            add a,(hl)
            ld b,a
            call solid_at
            pop hl
            jr nz,bf_hit
            inc hl
            jr bf_x
bf_yn:      inc de
            jr bf_y
bf_ok:      pop de
            pop bc
            or a
            ret
bf_hit:     pop de
            pop bc
            scf
            ret

; ===================================================================== drawing
render:
            call draw_tiles
            call draw_ents
            call draw_player
            call dark_cover
            call draw_hud
            call draw_wind
            jp lcd_copy

draw_tiles:
            ld hl,remap             ; tiles that are about to swap flicker
            xor a
dtr_l:      ld (hl),a
            inc hl
            inc a
            cp 16
            jr nz,dtr_l
            ld a,(stg_pulse)
            or a
            jr z,dt_go
            ld b,a
            ld a,(frame)
            add a,20
            and b
            cp 20
            jr nc,dt_go
            ld a,(frame)
            and 2
            jr z,dt_go
            ld a,12
            ld (remap+11),a
            dec a
            ld (remap+12),a
dt_go:      ld hl,room
            ld de,GBUF+96
            ld c,7
dt_row:     ld b,12
dt_col:     push bc
            ld a,(hl)
            inc hl
            push hl
            ld hl,remap
            add a,l
            ld l,a
            adc a,h
            sub l
            ld h,a
            ld a,(hl)
            add a,a
            add a,a
            add a,a
            ld l,a
            ld h,0
            ld bc,(stg_tgfx)
            add hl,bc
            push de
            ld b,8
dt_px:      ld a,(hl)
            ld (de),a
            inc hl
            ld a,e
            add a,12
            ld e,a
            adc a,d
            sub e
            ld d,a
            djnz dt_px
            pop de
            inc de
            pop hl
            pop bc
            djnz dt_col
            push hl
            ld hl,84
            add hl,de
            ex de,hl
            pop hl
            dec c
            jr nz,dt_row
            ret

; dark rooms: black everywhere but a window around Jenkin
dark_cover:
            ld a,(dark)
            or a
            ret z
            ld a,(px)
            sub 12
            jr nc,dk_1
            xor a
dk_1:       rrca
            rrca
            rrca
            and $1F
            ld (dk_c0),a
            ld a,(px)
            add a,19
            rrca
            rrca
            rrca
            and $1F
            ld (dk_c1),a
            ld a,(py)
            sub 12
            jr nc,dk_2
            xor a
dk_2:       ld (dk_r0),a
            ld a,(py)
            add a,20
            ld (dk_r1),a
            ld hl,GBUF+96
            ld c,8                  ; y
dk_row:     ld e,0                  ; e = 1: this row is inside the light
            ld a,(dk_r0)
            ld d,a
            ld a,c
            cp d
            jr c,dk_rs
            ld a,(dk_r1)
            ld d,a
            ld a,c
            cp d
            jr nc,dk_rs
            inc e
dk_rs:      ld b,0                  ; column
dk_col:     ld a,e
            or a
            jr z,dk_fill
            ld a,(dk_c0)
            ld d,a
            ld a,b
            cp d
            jr c,dk_fill
            ld a,(dk_c1)
            ld d,a
            ld a,b
            cp d
            jr z,dk_skip
            jr c,dk_skip
dk_fill:    ld (hl),$FF
dk_skip:    inc hl
            inc b
            ld a,b
            cp 12
            jr nz,dk_col
            inc c
            ld a,c
            cp 64
            jr nz,dk_row
            ret

; streaks across the screen while a gust blows
draw_wind:
            ld a,(rprops)
            bit 5,a
            ret z
            ld a,(frame)
            and 127
            cp 48
            ret nc
            ld a,(rprops)
            rlca
            rlca
            and 3
            ld (tmp1),a
            ld b,3
dw_l:       push bc
            ld a,b
            add a,a
            add a,a
            add a,a
            add a,a                 ; 16 * k
            ld c,a
            ld a,(frame)
            add a,a
            add a,a
            ld e,a
            ld a,(tmp1)
            and 1                   ; up / left: the other way
            ld a,e
            jr z,dw_f
            neg
dw_f:       add a,c
            add a,c
            add a,c
            ld e,a                  ; moving position
            ld a,(tmp1)
            cp 2
            jr c,dw_v
            ld a,e                  ; sideways wind: horizontal dashes
            and 63
            add a,14
            ld b,a
            ld a,c
            add a,6
            ld c,a
            ld d,6
            call hline
            jr dw_n
dw_v:       ld a,c                  ; up/down wind: vertical dashes
            add a,c
            add a,8
            ld b,a
            ld a,e
            and 31
            add a,14
            ld c,a
            ld d,5
            call vline
dw_n:       pop bc
            djnz dw_l
            ret

draw_hud:
            ld hl,GBUF
            ld b,96
            xor a
dh_clr:     ld (hl),a
            inc hl
            djnz dh_clr
            ld a,(gs_maxhp)
            ld b,a
            ld c,0                  ; heart number
            ld d,0                  ; x
dh_heart:   push bc
            push de
            ld hl,php
            ld a,c
            cp (hl)
            ld hl,hud_full
            jr c,dh_draw
            ld hl,hud_empty
dh_draw:    ld a,d
            ld e,1
            call putspr
            pop de
            pop bc
            ld a,d
            add a,7
            ld d,a
            inc c
            djnz dh_heart
            ld hl,gem
            ld a,63
            ld e,1
            call putspr
            ld hl,(gs_gems)
            ld de,$4602             ; x=70 y=2
            call draw_num3
            ld hl,key
            ld a,82
            ld e,1
            call putspr
            ld a,(gs_keys)
            ld de,$5A02             ; x=90 y=2
            jp draw_num1

draw_player:
            ld a,(pinv)
            and 4
            jr nz,dp_sword          ; blink while invulnerable
            ld a,(pdir)
            add a,a
            ld c,a
            ld a,(patk)
            or a
            jr nz,dp_f
            ld a,(pwalk)
            rrca
            rrca
            rrca
            and 1
            add a,c
            ld c,a
dp_f:       ld a,c
            add a,a
            add a,a
            add a,a
            add a,a
            ld l,a
            ld h,0
            ld de,player_gfx
            add hl,de
            ld a,(py)
            ld e,a
            ld a,(px)
            call putspr
dp_sword:   ld a,(patk)
            or a
            ret z
            call sword_entry
            ld a,(hl)               ; sprite number
            add a,a
            add a,a
            add a,a
            add a,a
            ld c,a
            inc hl
            ld a,(px)
            add a,(hl)
            ld b,a
            inc hl
            ld a,(py)
            add a,(hl)
            cp 8
            ret c
            cp 200
            ret nc
            ld e,a
            ld l,c
            ld h,0
            push de
            ld de,sword_gfx
            add hl,de
            pop de
            ld a,b
            jp putspr

draw_ents:
            ld ix,ents
            ld b,NENTS
de_loop:    push bc
            ld a,(ix+0)
            or a
            jr z,de_next
            ld a,(ix+8)
            bit 7,a
            jr nz,de_next           ; hidden
            ld a,(ix+6)
            or a
            jr z,de_vis
            ld a,(frame)
            and 4
            jr nz,de_next           ; flash when hurt
de_vis:     call de_one
de_next:    ld de,ES
            add ix,de
            pop bc
            djnz de_loop
            ret

de_one:     ld a,(ix+0)
            cp E_BOSS
            jr z,de_boss
            jr nc,de_eng
            dec a                   ; stage enemy: 32 bytes per kind
            rrca
            rrca
            rrca
            ld l,a
            ld h,0
            ld de,(stg_egfx)
            add hl,de
            ld a,(frame)
            and 8
            jr z,de_spr
            ld de,16
            add hl,de
            jr de_spr
de_eng:     cp E_NPC
            jr c,de_e1
            ld a,(ix+9)
            call talk_ptr
            jr de_spr
de_e1:      sub E_PUFF
            add a,a
            add a,a
            ld hl,ent_gfx
            add a,l
            ld l,a
            adc a,h
            sub l
            ld h,a
            ld a,(frame)
            and 8
            jr z,de_f0
            inc hl
            inc hl
de_f0:      ld a,(hl)
            inc hl
            ld h,(hl)
            ld l,a
de_spr:     ld e,(ix+2)
            ld a,(ix+1)
            jp putspr
de_boss:    ld a,(b_hide)
            or a
            ret nz
            ld hl,(stg_bgfx)
            ld a,(b_stun)
            or a
            jr nz,db_1
            ld a,(frame)
            and 8
            jr z,db_0
db_1:       ld de,64
            add hl,de
db_0:       ld e,(ix+2)
            ld a,(ix+1)
            ld b,a
            ld a,(b_pat)            ; shakes before a charge
            dec a
            jr nz,db_2
            ld a,(b_sub)
            or a
            jr nz,db_2
            ld a,(frame)
            and 2
            add a,b
            dec a
            ld b,a
db_2:       ld a,b
            ; fall into putspr16

; hl = 16x16 sprite (4 masked 8x8 parts), a = x, e = y
putspr16:
            ld b,a
            ld c,e
            push bc
            call putspr             ; top-left
            pop bc
            push bc
            ld a,b
            add a,8
            ld e,c
            call putspr             ; top-right
            pop bc
            push bc
            ld a,c
            add a,8
            ld e,a
            ld a,b
            call putspr             ; bottom-left
            pop bc
            ld a,c
            add a,8
            ld e,a
            ld a,b
            add a,8
            jp putspr               ; bottom-right

ent_gfx:    dw puff,puff, heart,heart, gem,gem, key,key, vessel,vessel
            dw bell,bell, shuri0,shuri1, orb0,orb1, boulder0,boulder1
            dw stash,stash

; masked 8x8 sprite. hl = sprite (8 mask + 8 image bytes), a = x, e = y
; returns hl advanced past the sprite (so 16x16 parts chain)
putspr:
            push hl
            ld bc,16
            add hl,bc
            ex (sp),hl              ; stack: next sprite; hl = this sprite
            cp 96
            jp nc,ps_out
            ld (ps_ptr),hl
            ld c,a
            ld a,e
            cp 64
            jp nc,ps_out
            ld a,64
            sub e
            cp 8
            jr c,ps_r
            ld a,8
ps_r:       ld (ps_rows),a
            ld a,c
            cp 89
            ld a,0
            jr c,ps_nr1
            inc a
ps_nr1:     ld (ps_nr),a
            ld a,c
            and 7
            ld (ps_shift),a
            call buf_addr
            ld de,(ps_ptr)
            ld a,(ps_rows)
            ld b,a
ps_row:     push bc
            push de
            ld a,(de)               ; mask
            ld c,a
            ld d,0
            ld a,(ps_shift)
            or a
            jr z,ps_m0
            ld b,a
ps_m1:      srl c
            rr d
            djnz ps_m1
ps_m0:      ld a,c
            cpl
            and (hl)
            ld (hl),a
            ld a,(ps_nr)
            or a
            jr nz,ps_m2
            inc hl
            ld a,d
            cpl
            and (hl)
            ld (hl),a
            dec hl
ps_m2:      pop de
            push de
            ld a,e
            add a,8
            ld e,a
            adc a,d
            sub e
            ld d,a
            ld a,(de)               ; image
            ld c,a
            ld d,0
            ld a,(ps_shift)
            or a
            jr z,ps_i0
            ld b,a
ps_i1:      srl c
            rr d
            djnz ps_i1
ps_i0:      ld a,c
            or (hl)
            ld (hl),a
            ld a,(ps_nr)
            or a
            jr nz,ps_i2
            inc hl
            ld a,d
            or (hl)
            ld (hl),a
            dec hl
ps_i2:      pop de
            inc de
            ld bc,12
            add hl,bc
            pop bc
            djnz ps_row
ps_out:     pop hl
            ret

; c = x, e = y -> hl = address in GBUF
buf_addr:
            ld l,e
            ld h,0
            ld d,h
            ld e,l
            add hl,hl
            add hl,de
            add hl,hl
            add hl,hl
            ld a,c
            rrca
            rrca
            rrca
            and $1F
            ld e,a
            add hl,de
            ld de,GBUF
            add hl,de
            ret

clr_gbuf:
            ld hl,GBUF
            ld de,GBUF+1
            ld bc,767
            ld (hl),0
            ldir
            ret

draw_border:
            ld hl,GBUF
            ld b,12
db_top:     ld (hl),$FF
            inc hl
            djnz db_top
            ld b,62
            ld de,11
db_side:    set 7,(hl)
            add hl,de
            set 0,(hl)
            inc hl
            djnz db_side
            ld b,12
db_bot:     ld (hl),$FF
            inc hl
            djnz db_bot
            ret

; --- text (3x5 font, 4 px per character)
; a = glyph, d = x, e = y. keeps bc, de, hl
draw_char:
            push bc
            push de
            push hl
            push de
            ld l,a
            ld h,0
            ld b,h
            ld c,l
            add hl,hl
            add hl,hl
            add hl,bc
            ld bc,font
            add hl,bc
            ex (sp),hl              ; stack: glyph ptr, hl = x/y
            ld c,h
            ld e,l
            call buf_addr
            ld a,c
            and 7
            ld (ps_shift),a
            pop de
            ld b,5
dc_row:     push bc
            ld a,(de)
            ld c,a
            ld a,(ps_shift)
            ld b,a
            xor a
            inc b
            dec b
            jr z,dc_0
dc_1:       srl c
            rra
            djnz dc_1
dc_0:       ld b,a
            ld a,c
            or (hl)
            ld (hl),a
            ld a,b
            or a
            jr z,dc_2
            inc hl
            or (hl)
            ld (hl),a
            dec hl
dc_2:       inc de
            ld bc,12
            add hl,bc
            pop bc
            djnz dc_row
            pop hl
            pop de
            pop bc
            ret

; hl = string, d = x, e = y.  $FE = new line, $FF = end
draw_str:
            ld a,d
            ld (ds_x0),a
ds_loop:    ld a,(hl)
            inc hl
            cp $FF
            ret z
            cp $FE
            jr nz,ds_ch
            ld a,(ds_x0)
            ld d,a
            ld a,e
            add a,7
            ld e,a
            jr ds_loop
ds_ch:      call draw_char
            ld a,d
            add a,4
            ld d,a
            jr ds_loop

; hl = 0..999 at d, e (three digits)
draw_num3:
            ld b,0
dn3_h:      push hl
            push de
            ld de,100
            or a
            sbc hl,de
            pop de
            jr c,dn3_t
            inc sp
            inc sp
            inc b
            jr dn3_h
dn3_t:      pop hl
            ld a,b
            add a,26
            call draw_char
            ld a,d
            add a,4
            ld d,a
            ld a,l
            ; fall into draw_num2
; a = 0..99 at d, e
draw_num2:
            ld b,0
dn_10:      cp 10
            jr c,dn_1
            sub 10
            inc b
            jr dn_10
dn_1:       ld c,a
            ld a,b
            add a,26
            call draw_char
            ld a,d
            add a,4
            ld d,a
            ld a,c
draw_num1:  add a,26
            jp draw_char

; full-screen message box. hl = text. waits for 2nd
msg_screen:
            push ix
            push hl
            call clr_gbuf
            call draw_border
            pop hl
            ld de,$0304
            call draw_str
            ld hl,txt_press
            ld de,$4237             ; x=66 y=55
            call draw_str
            call lcd_copy
            call wait_2nd
            pop ix
            ret

wait_2nd:
            call read_keys
w2_loop:    call frame_delay
            call read_keys
            ld a,(newkeys)
            bit K_2ND,a
            jr z,w2_loop
            ld a,$FF                ; swallow the press
            ld (keys),a
            ret

; MODE: what Jenkin carries and how the stage stands
status_screen:
            call clr_gbuf
            call draw_border
            ld hl,(stg_tname)
            ld de,$0303
            call draw_str
            ld hl,txt_st_keys
            ld de,$040C
            call draw_str
            ld a,(gs_keys)
            ld de,$2C0C
            call draw_num1
            ld hl,txt_st_boss
            ld de,$0413
            call draw_str
            ld a,(gs_boss)
            or a
            ld hl,txt_beaten
            jr nz,ss_1
            ld hl,txt_awake
ss_1:       ld de,$2C13
            call draw_str
            ld hl,txt_st_gems
            ld de,$041A
            call draw_str
            ld hl,(gs_gems)
            ld de,$2C1A
            call draw_num3
            ld a,(gs_ms)            ; next milestone
            cp NMS
            jr nc,ss_2
            call ms_ptr
            ld a,(hl)
            inc hl
            ld h,(hl)
            ld l,a
            push hl
            ld hl,txt_st_next
            ld de,$401A
            call draw_str
            pop hl
            ld de,$501A
            call draw_num3
ss_2:       ld hl,txt_st_katana
            ld de,$0421
            call draw_str
            ld a,(gs_swlv)
            inc a
            ld de,$2C21
            call draw_num1
            ld hl,txt_st_shuri
            ld de,$0428
            call draw_str
            ld a,(gs_shlv)
            inc a
            ld de,$2C28
            call draw_num1
            ld hl,txt_bells
            ld de,$042F
            call draw_str
            ld a,(gs_bells)
            ld de,$202F
            call draw_num1
            ld hl,txt_press
            ld de,$4237
            call draw_str
            call lcd_copy
            jp wait_2nd

; ---------------------------------------------------------------------
; ENTER: pause. Freezes the game under a small PAUSED box
pause_screen:
            ld hl,GBUF+12*25+3      ; clear a box 48 x 15 px in the middle
            ld c,15
pz_row:     ld b,6
            push hl
pz_col:     ld (hl),0
            inc hl
            djnz pz_col
            pop hl
            ld de,12
            add hl,de
            dec c
            jr nz,pz_row
            ld b,24                 ; box outline
            ld c,25
            ld d,48
            ld e,15
            call rect
            ld hl,txt_paused
            ld de,$241E             ; x=36 y=30
            call draw_str
            call lcd_copy
            call read_keys
pz_wait:    call frame_delay
            call read_keys
            ld a,(newkeys2)
            and 2                   ; ENTER again
            jr nz,pz_done
            ld a,(newkeys)
            bit K_2ND,a
            jr z,pz_wait
pz_done:    ld a,$FF                ; swallow the press
            ld (keys),a
            ld (keys2),a
            ret

; GRAPH: map of the stage. Rooms you have visited, Jenkin's spot,
; the paths between rooms and the boss room
map_screen:
            call clr_gbuf
            call draw_border
            ld hl,(stg_tname)
            ld de,$0303
            call draw_str
            xor a
            ld (mp_i),a
mp_room:    ld a,(mp_i)
            ld hl,gs_visbits
            call test_bit
            jp z,mp_next
            call mp_origin          ; mp_x, mp_y = room's corner
            ld a,(mp_x)
            ld b,a
            ld a,(mp_y)
            ld c,a
            ld a,(stg_mbw)
            ld d,a
            ld a,(stg_mbh)
            ld e,a
            call rect
            ld a,(mp_i)
            call room_ptr
            ld de,42
            add hl,de
            ld a,(hl)               ; exits: bit 0 N, 1 S, 2 W, 3 E
            ld (tmp2),a
            ld a,(stg_mbh)          ; middle of the box
            srl a
            ld e,a
            ld a,(stg_mbw)
            srl a
            ld d,a
            ld a,(tmp2)
            bit 3,a
            jr z,mp_noe
            ld a,(mp_x)
            ld hl,stg_mbw
            add a,(hl)
            ld b,a
            ld a,(mp_y)
            add a,e
            ld c,a
            push de
            ld a,(stg_msx)
            sub (hl)
            ld d,a
            call hline
            pop de
mp_noe:     ld a,(tmp2)
            bit 1,a
            jr z,mp_nos
            ld a,(mp_x)
            add a,d
            ld b,a
            ld a,(mp_y)
            ld hl,stg_mbh
            add a,(hl)
            ld c,a
            push de
            ld a,(stg_msy)
            sub (hl)
            ld d,a
            call vline
            pop de
mp_nos:     ld a,(tmp2)             ; north and west links too, so a way
            bit 2,a                 ; into an unseen room always shows
            jr z,mp_now
            ld a,(stg_msx)
            ld hl,stg_mbw
            sub (hl)
            ld b,a
            ld a,(mp_x)
            sub b
            ld b,a
            ld a,(mp_y)
            add a,e
            ld c,a
            push de
            ld a,(stg_msx)
            sub (hl)
            ld d,a
            call hline
            pop de
mp_now:     ld a,(tmp2)
            bit 0,a
            jr z,mp_non
            ld a,(stg_msy)
            ld hl,stg_mbh
            sub (hl)
            ld c,a
            ld a,(mp_y)
            sub c
            ld c,a
            ld a,(mp_x)
            add a,d
            ld b,a
            push de
            ld a,(stg_msy)
            sub (hl)
            ld d,a
            call vline
            pop de
mp_non:     ; boss room still guarded: draw a '!'
            ld a,(stg_broom)
            ld b,a
            ld a,(mp_i)
            cp b
            jr nz,mp_nob
            ld a,(gs_boss)
            or a
            jr nz,mp_nob
            push de
            ld a,(mp_x)
            add a,d
            dec a
            ld d,a
            ld a,(mp_y)
            add a,e
            sub 2
            ld e,a
            ld a,37                 ; '!'
            call draw_char
            pop de
mp_nob:     ld a,(roomidx)          ; Jenkin's room: a solid block
            ld b,a
            ld a,(mp_i)
            cp b
            jr nz,mp_next
            ld a,(mp_x)
            add a,d
            dec a
            ld b,a
            ld a,(mp_y)
            add a,e
            dec a
            ld c,a
            ld d,3
            call hline
            inc c
            call hline
            inc c
            call hline
mp_next:    ld hl,mp_i
            inc (hl)
            ld a,(stg_n)
            cp (hl)
            jp nz,mp_room
            ld hl,txt_press
            ld de,$4237
            call draw_str
            call lcd_copy
            call read_keys
mp_wait:    call frame_delay
            call read_keys
            ld a,(newkeys2)
            and 1                   ; GRAPH again
            jp nz,pz_done
            ld a,(newkeys)
            bit K_2ND,a
            jr z,mp_wait
            jp pz_done

; room (mp_i) -> mp_x, mp_y (top-left of its box on the map)
mp_origin:
            ld a,(mp_i)
            ld b,0
            ld hl,stg_w
mo_div:     cp (hl)
            jr c,mo_done
            sub (hl)
            inc b
            jr mo_div
mo_done:    ld c,a                  ; c = column, b = row
            ld a,(stg_mx)
            inc c
            jr mo_xc
mo_xl:      ld hl,stg_msx
            add a,(hl)
mo_xc:      dec c
            jr nz,mo_xl
            ld (mp_x),a
            ld a,(stg_my)
            inc b
            jr mo_yc
mo_yl:      ld hl,stg_msy
            add a,(hl)
mo_yc:      djnz mo_yl
            ld (mp_y),a
            ret

; b = x, c = y, d = length
hline:      push bc
            push de
hl_l:       call pset
            inc b
            dec d
            jr nz,hl_l
            pop de
            pop bc
            ret
vline:      push bc
            push de
vl_l:       call pset
            inc c
            dec d
            jr nz,vl_l
            pop de
            pop bc
            ret
; outline: b = x, c = y, d = width, e = height
rect:       push bc
            push de
            call hline              ; top
            push de
            ld d,e
            call vline              ; left
            pop de
            push bc
            ld a,c
            add a,e
            dec a
            ld c,a
            call hline              ; bottom
            pop bc
            ld a,b
            add a,d
            dec a
            ld b,a
            ld d,e
            call vline              ; right
            pop de
            pop bc
            ret
; set pixel b = x, c = y. keeps bc, de
pset:       ld a,b
            cp 96
            ret nc
            ld a,c
            cp 64
            ret nc
            push bc
            push de
            push hl
            ld e,c
            ld c,b
            call buf_addr
            ld a,c
            and 7
            ld b,a
            ld a,$80
            inc b
ps_sh:      dec b
            jr z,ps_set
            rrca
            jr ps_sh
ps_set:     or (hl)
            ld (hl),a
            pop hl
            pop de
            pop bc
            ret

; ===================================================================== hardware
lcd_cmd:
            call lcd_wait
            out ($10),a
            ret

lcd_wait:                           ; ~100 T-states between LCD commands
            push bc
            ld b,5
lw_l:       djnz lw_l
            pop bc
            ret

lcd_copy:
            ld hl,GBUF
            ld c,$20
lc_col:     ld a,$80
            call lcd_cmd
            ld a,c
            call lcd_cmd
            push hl
            ld b,64
            ld de,12
            call lcd_wait
lc_row:     ld a,(hl)
            out ($11),a
            add hl,de
            ex (sp),hl
            ex (sp),hl
            djnz lc_row
            pop hl
            inc hl
            inc c
            ld a,c
            cp $2C
            jr nz,lc_col
            ret

; reads the keypad into (keys); (newkeys) = keys pressed this frame
read_keys:
            ld a,(keys)
            ld (keysprev),a
            ld a,(keys2)
            ld (keys2prev),a
            ld c,0
            ld a,$FE                ; arrows
            call key_group
            and $0F
            ld b,a
            ld a,$BF                ; 2nd (bit 5), MODE (bit 6)
            call key_group
            bit 5,a
            jr z,rk_1
            set K_2ND,b
rk_1:       bit 6,a
            jr z,rk_1b
            set K_MODE,b
rk_1b:      bit 0,a                 ; GRAPH = map
            jr z,rk_2
            set 0,c
rk_2:       ld a,$DF                ; ALPHA (bit 7)
            call key_group
            bit 7,a
            jr z,rk_3
            set K_ALPHA,b
rk_3:       ld a,$FD                ; CLEAR (bit 6)
            call key_group
            bit 0,a                 ; ENTER = pause
            jr z,rk_3b
            set 1,c
rk_3b:      bit 6,a
            jr z,rk_4
            set K_CLEAR,b
rk_4:       ld a,c
            ld (keys2),a
            ld a,(keys2prev)
            cpl
            and c
            ld (newkeys2),a
            ld a,b
            ld (keys),a
            ld a,(keysprev)
            cpl
            and b
            ld (newkeys),a
            bit K_CLEAR,a
            ret z
            ld a,(in_game)          ; quit; keep the checkpoint if mid-game
            or a
            jp z,quit
            jp quit_save

key_group:                          ; a = group mask -> a = pressed bits
            push bc
            ld c,a
            ld a,$FF
            out ($01),a
            ld b,8
kg_1:       djnz kg_1
            ld a,c
            out ($01),a
            ld b,8
kg_2:       djnz kg_2
            in a,($01)
            cpl
            pop bc
            ret

frame_delay:
            ld bc,FRAME_WAIT
fd_l:       dec bc
            ld a,b
            or c
            jr nz,fd_l
            ret
FRAME_WAIT  equ 4000

; xorshift 16 (7,9,8). returns a; keeps everything else
rand:
            push hl
            ld hl,(rng)
            ld a,h
            rra
            ld a,l
            rra
            xor h
            ld h,a
            ld a,l
            rra
            ld a,h
            rra
            xor l
            ld l,a
            xor h
            ld h,a
            ld (rng),hl
            pop hl
            ret

code_end:
            include "data.inc"

prog_end:
DATA_LEN    equ prog_end-DATA_AT
