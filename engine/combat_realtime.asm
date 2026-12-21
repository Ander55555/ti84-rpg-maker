; =====================================================================
;  COMBAT MODULE: REAL-TIME (the Blade of the Nine Oni fighting)
;  Included by engine.asm when COMBAT_TURN is 0. The engine calls:
;    he_one   ix = an enemy or the boss struck by boxa for (hitdmg)
;             damage, coming from (hit_dir)
;    ai_boss  ix = the boss, once a frame
;  Shared helpers it uses: ent_kill, ent_touch, ent_step, spawn, rand,
;  dir_to_player, aim8, spawn_shot ... (see engine.asm)
; =====================================================================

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
            jp ent_kill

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

