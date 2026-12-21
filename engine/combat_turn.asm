; =====================================================================
;  COMBAT MODULE: TURN-BASED
;  Included by engine.asm when COMBAT_TURN is 1. Walking about is the
;  same as in real-time games, but touching a foe, or striking it with
;  the sword or a thrown weapon (a first strike), opens a battle screen:
;  FIGHT, THROW, GUARD or RUN, then the foe's turn.
;  The engine calls:
;    battle   ix = the foe on the field (kinds 1-4, or the boss)
;             a = first-strike damage (0 = none). Keeps ix.
;    he_one   ix = a foe struck by boxa for (hitdmg) damage
;    ai_boss  ix = the boss, once a frame
;  RAM for this module: mod_ram (32 bytes).
; =====================================================================
bt_foe      equ mod_ram             ; 2
bt_cur      equ mod_ram+2           ; menu cursor: bit 0 column, bit 1 row
bt_guard    equ mod_ram+3
bt_num      equ mod_ram+4

he_one:     ld a,(hitdmg)           ; struck on the field: first strike
            jp battle

ai_boss:    ret                     ; the boss waits for its battle

battle:
            ld (bt_foe),ix
            ld b,a
            xor a
            ld (bt_cur),a
            ld (patk),a
            ld (pknock),a
            ld a,b
            or a
            jr z,bt_turn
            call bt_hit_foe         ; first strike
            jp z,bt_won
            jp bt_foe_turn
bt_turn:    xor a
            ld (bt_guard),a
            call bt_menu            ; a = 0 fight, 1 throw, 2 guard, 3 run
            or a
            jr nz,bt_t1
            call rand               ; fight: 1 in 8 misses
            and 7
            jr z,bt_miss
            ld a,(gs_swlv)
            add a,SWORD_DMG
            ld b,a
            call bt_armor
            ld a,b
            call bt_hit_foe
            jp z,bt_won
            jp bt_foe_turn
bt_t1:      dec a
            jr nz,bt_t2
            ld a,(gs_shlv)          ; throw: weaker, never misses
            inc a
            call bt_hit_foe
            jp z,bt_won
            jp bt_foe_turn
bt_t2:      dec a
            jr nz,bt_t3
            inc a                   ; guard
            ld (bt_guard),a
            ld hl,txt_b_guard
            call bt_say
            jp bt_foe_turn
bt_t3:      ld ix,(bt_foe)          ; run: never from the boss
            ld a,(ix+0)
            cp E_BOSS
            jr z,bt_nofl
            call rand
            and 1
            jr z,bt_nofl
            ld hl,txt_b_fled
            call bt_say
            ld ix,(bt_foe)
            call dir_to_player
            ld (pkdir),a
            xor 1
            ld (ix+7),a             ; the foe staggers the other way
            ld (ix+6),20
            ld a,KNOCK_TIME+8
            ld (pknock),a
            jp bt_end
bt_nofl:    ld hl,txt_b_nofl
            call bt_say
            jp bt_foe_turn
bt_miss:    ld hl,txt_b_miss
            call bt_say
bt_foe_turn:
            call rand               ; 1 in 4 misses
            and 3
            jr z,bt_fmiss
            ld a,(bt_guard)
            or a
            jr nz,bt_block
            ld a,TOUCH_DMG
            push af
            call hurt_player
            pop af
            ld hl,txt_b_ouch
            call bt_say_n
            ld a,(php)
            or a
            jp nz,bt_turn
            jp bt_end               ; 0 hearts: the main loop ends the game
bt_fmiss:   ld hl,txt_b_fmiss
            call bt_say
            jp bt_turn
bt_block:   ld hl,txt_b_block
            call bt_say
            jp bt_turn
bt_won:     ld hl,txt_b_won
            call bt_say
            ld ix,(bt_foe)
            call ent_kill
bt_end:     ld a,INV_TIME
            ld (pinv),a
            ld ix,(bt_foe)
            ret

; a = damage to the foe. z = beaten
bt_hit_foe:
            ld ix,(bt_foe)
            ld b,a
            ld a,(ix+5)
            sub b
            jr nc,bh_1
            xor a
bh_1:       ld (ix+5),a
            ld a,b
            ld hl,txt_b_hit
            call bt_say_n
            ld ix,(bt_foe)
            ld a,(ix+5)
            or a
            ret

; b = damage: armored foes take 1 less (at least 1)
bt_armor:   ld ix,(bt_foe)
            ld a,(ix+0)
            cp E_BOSS
            ret z
            call get_edef
            inc hl
            inc hl
            inc hl
            ld a,(hl)
            and EF_ARMOR
            ret z
            dec b
            ret nz
            inc b
            ret

; the battle scene: the foe and its HP, Jenkin and his hearts
bt_draw:
            call clr_gbuf
            call draw_border
            ld ix,(bt_foe)
            ld a,(ix+0)
            cp E_BOSS
            jr z,bd_boss
            dec a                   ; enemy kind: 32 bytes each
            rrca
            rrca
            rrca
            ld l,a
            ld h,0
            ld de,(stg_egfx)
            add hl,de
            ld a,(frame)
            and 16
            jr z,bd_f0
            ld de,16
            add hl,de
bd_f0:      ld a,20
            ld e,10
            call putspr
            jr bd_hp
bd_boss:    ld hl,(stg_bgfx)
            ld a,16
            ld e,6
            call putspr16
bd_hp:      ld hl,txt_b_foe
            ld de,$2A0C
            call draw_str
            inc d
            inc d
            inc d
            inc d
            ld ix,(bt_foe)
            ld a,(ix+5)
            call bt_numa
            ld hl,player_0
            ld a,20
            ld e,25
            call putspr
            ld hl,txt_b_you
            ld de,$2A1B
            call draw_str
            inc d
            inc d
            inc d
            inc d
            ld a,(php)
            call draw_num1
            ld a,d
            add a,4
            ld d,a
            ld a,43                 ; '/'
            call draw_char
            ld a,d
            add a,4
            ld d,a
            ld a,(gs_maxhp)
            jp draw_num1

; the menu. -> a = choice
bt_menu:
            call read_keys
bm_draw:    call bt_draw
            ld hl,txt_b_menu
            ld de,$0A27
            call draw_str
            ld a,(bt_cur)
            ld d,5
            bit 0,a
            jr z,bm_1
            ld d,45
bm_1:       ld e,39
            bit 1,a
            jr z,bm_2
            ld e,46
bm_2:       ld a,45                 ; '>'
            call draw_char
            call lcd_copy
bm_wait:    call frame_delay
            call read_keys
            ld a,(newkeys)
            ld c,a
            and $0F                 ; arrows move the cursor
            jr z,bm_sel
            and 6                   ; left or right
            ld a,(bt_cur)
            jr z,bm_ud
            xor 1
            jr bm_set
bm_ud:      xor 2
bm_set:     ld (bt_cur),a
            jr bm_draw
bm_sel:     bit K_2ND,c
            jr z,bm_wait
            ld a,(bt_cur)
            ret

; hl = message, then (bt_say_n) the number a after it. Waits for 2nd
bt_say:     ld a,$FF
bt_say_n:   ld (bt_num),a
            push hl
            call bt_draw
            pop hl
            ld de,$0527
            call draw_str
            ld a,(bt_num)
            cp $FF
            jr z,bs_w
            inc d
            inc d
            inc d
            inc d
            call bt_numa
bs_w:       ld hl,txt_press
            ld de,$4237
            call draw_str
            call lcd_copy
            jp wait_2nd

; a = 0..99 at d, e: one digit or two
bt_numa:    cp 10
            jp c,draw_num1
            jp draw_num2
