// CARDINAL-LITE-01: 작품 저장(json)은 이 호스트에서 쓰지 않음 — 모듈 dataToJson/dataFromJson이 컴파일되게만(모두 빈 값)
#pragma once
typedef struct json_t json_t;
static inline json_t* json_object(void) { return 0; }
static inline json_t* json_boolean(int) { return 0; }
static inline json_t* json_integer(long long) { return 0; }
static inline json_t* json_real(double) { return 0; }
static inline int json_object_set_new(json_t*, const char*, json_t*) { return 0; }
static inline json_t* json_object_get(const json_t*, const char*) { return 0; }
static inline int json_boolean_value(const json_t*) { return 0; }
static inline long long json_integer_value(const json_t*) { return 0; }
static inline double json_number_value(const json_t*) { return 0; }
static inline int json_is_true(const json_t*) { return 0; }
