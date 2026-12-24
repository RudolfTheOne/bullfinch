cmake_minimum_required(VERSION 3.22)

# Keep in step with scripts/fetch-juce.sh. The build itself never downloads anything.
set(JUCE_COMMIT ae9ad0d7bc5f7a96d11c69b23c1560132aadb99a) # 9.0.7

if(APPLE)
  set(CMAKE_OSX_DEPLOYMENT_TARGET 11.0 CACHE STRING "")
endif()

if(WIN32)
  # Windows shows the interface in WebView2; scripts/fetch-windows.ps1 fetches its SDK here.
  set(JUCE_WEBVIEW2_PACKAGE_LOCATION "${CMAKE_CURRENT_SOURCE_DIR}/third_party" CACHE PATH "")
  set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
endif()

project(Bullfinch VERSION 0.5.0 LANGUAGES C CXX)
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

set(JUCE_DIR "${CMAKE_CURRENT_SOURCE_DIR}/third_party/JUCE" CACHE PATH "JUCE source folder")
execute_process(COMMAND git -C "${JUCE_DIR}" rev-parse HEAD
  OUTPUT_VARIABLE JUCE_HEAD OUTPUT_STRIP_TRAILING_WHITESPACE ERROR_QUIET)
if(NOT JUCE_HEAD STREQUAL JUCE_COMMIT)
  message(FATAL_ERROR "JUCE ${JUCE_COMMIT} not found in ${JUCE_DIR}. Run scripts/fetch-juce.sh first.")
endif()
add_subdirectory("${JUCE_DIR}" JUCE EXCLUDE_FROM_ALL)

juce_add_plugin(Bullfinch
  COMPANY_NAME "Bullfinch"
  BUNDLE_ID "io.github.rudolftheone.bullfinch"
  PLUGIN_MANUFACTURER_CODE Blfn # these two codes identify the plugin in saved projects: never change them
  PLUGIN_CODE Bfch
  PRODUCT_NAME "Bullfinch"
  DESCRIPTION "Chord progressions with suggestions, voice leading and modulation"
  ICON_BIG "${CMAKE_CURRENT_SOURCE_DIR}/assets/icon-1024.png"
  ICON_SMALL "${CMAKE_CURRENT_SOURCE_DIR}/assets/icon-128.png"
  FORMATS VST3 Standalone
  VST3_CATEGORIES Instrument
  IS_SYNTH TRUE
  NEEDS_MIDI_INPUT TRUE
  NEEDS_MIDI_OUTPUT TRUE
  EDITOR_WANTS_KEYBOARD_FOCUS TRUE
  NEEDS_WEB_BROWSER TRUE
  NEEDS_WEBVIEW2 TRUE)

# The interface is packed into one archive, so files keep their folders.
set(WEB_DIR "${CMAKE_CURRENT_SOURCE_DIR}/web")
set(WEB_ZIP "${CMAKE_CURRENT_BINARY_DIR}/web.zip")
file(GLOB_RECURSE WEB_FILES CONFIGURE_DEPENDS "${WEB_DIR}/*.html" "${WEB_DIR}/*.js" "${WEB_DIR}/*.css" "${WEB_DIR}/*.png")
add_custom_command(OUTPUT "${WEB_ZIP}"
  COMMAND ${CMAKE_COMMAND} -E tar cf "${WEB_ZIP}" --format=zip index.html audio engine i18n ui
  WORKING_DIRECTORY "${WEB_DIR}"
  DEPENDS ${WEB_FILES})
juce_add_binary_data(BullfinchWeb HEADER_NAME WebData.h NAMESPACE WebData SOURCES "${WEB_ZIP}")

# The recordings behind the built-in sounds (scripts/make-sounds.mjs), also used by the demo in the browser.
juce_add_binary_data(BullfinchSounds SOURCES "${WEB_DIR}/sounds/piano.bin" "${WEB_DIR}/sounds/warm-keys.bin")

target_sources(Bullfinch PRIVATE
  src/Instrument.cpp
  src/PluginEditor.cpp
  src/PluginProcessor.cpp
  src/Song.cpp
  src/Updater.cpp)

target_compile_definitions(Bullfinch PUBLIC
  JUCE_WEB_BROWSER=1
  JUCE_USE_WIN_WEBVIEW2_WITH_STATIC_LINKING=1
  JUCE_USE_CURL=0
  JUCE_VST3_CAN_REPLACE_VST2=0)

target_link_libraries(Bullfinch
  PRIVATE BullfinchSounds BullfinchWeb juce::juce_audio_formats juce::juce_audio_utils juce::juce_cryptography juce::juce_dsp juce::juce_gui_extra
  PUBLIC juce::juce_recommended_config_flags juce::juce_recommended_lto_flags juce::juce_recommended_warning_flags)

if(APPLE)
  target_link_libraries(Bullfinch PRIVATE "-framework Security")
endif()

# Who made the piano's recordings, inside the bundle, as their licence asks.
set(CREDITS "${CMAKE_CURRENT_SOURCE_DIR}/assets/Credits.txt")
if(APPLE)
  foreach(format IN ITEMS VST3 Standalone)
    target_sources(Bullfinch_${format} PRIVATE "${CREDITS}")
  endforeach()
  set_source_files_properties("${CREDITS}" PROPERTIES MACOSX_PACKAGE_LOCATION Resources)
else()
  add_custom_command(TARGET Bullfinch_VST3 POST_BUILD
    COMMAND ${CMAKE_COMMAND} -E copy_if_different "${CREDITS}" "$<TARGET_FILE_DIR:Bullfinch_VST3>/../Resources/Credits.txt")
endif()

option(BULLFINCH_TESTS "Build the C++ tests" ON)
if(BULLFINCH_TESTS)
  enable_testing()
  foreach(name IN ITEMS plugin updater editor)
    set(target bullfinch_${name}_test)
    juce_add_console_app(${target})
    target_sources(${target} PRIVATE tests/${name}_test.cpp)
    target_include_directories(${target} PRIVATE src $<TARGET_PROPERTY:Bullfinch,INCLUDE_DIRECTORIES>)
    target_compile_definitions(${target} PRIVATE $<TARGET_PROPERTY:Bullfinch,COMPILE_DEFINITIONS>)
    target_link_libraries(${target} PRIVATE Bullfinch)
    add_test(NAME ${name} COMMAND ${target})
  endforeach()
endif()
